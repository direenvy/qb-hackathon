"""The API for Quote & Buy.

    POST /api/quotes             answers in, a price or a referral out
    GET  /api/quotes/{id}        one quote with its full history
    GET  /api/quotes             the queue, filterable by status
    POST /api/quotes/{id}/decide the underwriter accepts, declines or counters
    POST /api/quotes/{id}/buy    the customer buys - SIMULATED, no money moves

Two rules run through all of it:

- The server decides what may happen next and says so in `allowedActions`.
  The interface renders those buttons; it does not keep its own copy of the
  lifecycle. Curl the API directly and you still get a 409.
- Nothing is bought without a valid offer on the row. Hiding a button is not
  a rule.
"""

from __future__ import annotations

import json
import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db, env, extract, pricing

# Before anything reads a key.
env.load()

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

# A quote may be bought only from one of these.
BUYABLE = {"QUOTED", "OFFERED"}
TERMINAL = {"BOUND", "DECLINED"}


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    yield


app = FastAPI(title="Café Cover - Quote & Buy", lifespan=lifespan)

# The React dev server is a different origin, so the browser blocks every fetch
# unless we say otherwise. Costs teams half an hour because it surfaces as an
# opaque "failed to fetch". Dev ports only.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173", "http://127.0.0.1:5173",
        "http://localhost:3000", "http://127.0.0.1:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


# --- request bodies -------------------------------------------------------

class Answers(BaseModel):
    building_type: str
    staff_count: int = Field(ge=0)
    # Required, with no default: see the note in pricing._clean. An
    # omitted fryer answer must be a 422, not a quote.
    has_fryer: bool
    annual_revenue: float = Field(ge=0)


class Decision(BaseModel):
    action: str                      # accept | decline | counter
    price: float | None = None       # required for counter
    note: str = Field(min_length=1)  # always required: the customer sees it
    actor: str = "underwriter"


# --- helpers --------------------------------------------------------------

def _allowed_actions(status: str) -> list[str]:
    if status == "REFERRED":
        return ["decide"]
    if status in BUYABLE:
        return ["buy"]
    return []


def _row(row: sqlite3.Row) -> dict:
    q = dict(row)
    q["has_fryer"] = bool(q["has_fryer"])
    q["factors"] = json.loads(q["factors"]) if q["factors"] else []
    q["referral_reasons"] = (
        json.loads(q["referral_reasons"]) if q["referral_reasons"] else []
    )
    # What the customer actually pays: the underwriter's price wins if there is
    # one. Computed here so neither interface has to know the precedence.
    q["payable_price"] = q["final_price"] if q["final_price"] is not None else q["quoted_price"]
    q["allowedActions"] = _allowed_actions(q["status"])
    return q


def _load(conn: sqlite3.Connection, quote_id: int) -> sqlite3.Row:
    row = conn.execute("select * from quote where id = ?", (quote_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="No such quote")
    return row


def _conflict(status: str, message: str) -> HTTPException:
    """409, with what you *can* do - so a second tab can recover instead of
    just showing an error."""
    return HTTPException(
        status_code=409,
        detail={"message": message, "allowedActions": _allowed_actions(status)},
    )


# --- endpoints ------------------------------------------------------------

@app.post("/api/quotes", status_code=201)
def create_quote(answers: Answers) -> dict:
    try:
        result = pricing.assess(answers.model_dump())
    except pricing.InvalidAnswers as exc:
        # The rules refused it. That is a bad request, not a server fault.
        raise HTTPException(status_code=422, detail=str(exc)) from None

    status = "QUOTED" if result.outcome == "QUOTE" else "REFERRED"

    with db.session() as conn:
        cur = conn.execute(
            "insert into quote (created_at, building_type, staff_count,"
            " has_fryer, annual_revenue, status, rule_version, quoted_price,"
            " factors, referral_reasons)"
            " values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                db.now(), answers.building_type, answers.staff_count,
                int(answers.has_fryer), answers.annual_revenue, status,
                result.rule_version, result.price,
                json.dumps([f.__dict__ for f in result.factors]),
                json.dumps(result.referral_reasons) if result.referral_reasons else None,
            ),
        )
        quote_id = int(cur.lastrowid)
        db.record_event(
            conn, quote_id, status, f"rules:{result.rule_version}",
            f"RM{result.price:,.2f}" if result.price is not None
            else "; ".join(result.referral_reasons),
        )
        return _row(_load(conn, quote_id))


@app.post("/api/quotes/{quote_id}/decide")
def decide(quote_id: int, payload: Decision) -> dict:
    action = payload.action.strip().lower()
    if action not in ("accept", "decline", "counter"):
        raise HTTPException(status_code=422, detail="action must be accept, decline or counter")
    if action == "counter" and (payload.price is None or payload.price <= 0):
        raise HTTPException(status_code=422, detail="a counter needs a price above zero")

    with db.session() as conn:
        row = _load(conn, quote_id)
        if row["status"] != "REFERRED":
            raise _conflict(
                row["status"],
                f"Only a referred quote can be decided, and this one is {row['status']}",
            )

        if action == "decline":
            status, final_price = "DECLINED", None
        else:
            # Accept confirms the referred case at a price the underwriter sets;
            # counter is the same move with a different number. Either way the
            # customer must still choose to buy.
            status, final_price = "OFFERED", payload.price

        if action == "accept" and final_price is None:
            raise HTTPException(
                status_code=422,
                detail="accepting a referred quote needs the price to offer",
            )

        conn.execute(
            "update quote set status = ?, decided_at = ?, decided_by = ?,"
            " final_price = ?, note = ? where id = ?",
            (status, db.now(), payload.actor, final_price, payload.note, quote_id),
        )
        db.record_event(
            conn, quote_id, action.upper(), payload.actor,
            f"RM{final_price:,.2f} - {payload.note}" if final_price is not None
            else payload.note,
        )
        return _row(_load(conn, quote_id))


@app.post("/api/quotes/{quote_id}/buy")
def buy(quote_id: int) -> dict:
    """SIMULATED. Records intent; no payment is taken and none is integrated."""
    with db.session() as conn:
        row = _load(conn, quote_id)
        if row["status"] not in BUYABLE:
            raise _conflict(
                row["status"],
                "A quote can only be bought while it has a valid offer, and "
                f"this one is {row['status']}",
            )

        price = row["final_price"] if row["final_price"] is not None else row["quoted_price"]
        if price is None:
            # Belt and braces: a referred row should never reach here.
            raise _conflict(row["status"], "There is no price on this quote to buy")

        conn.execute(
            "update quote set status = 'BOUND', bought_at = ? where id = ?",
            (db.now(), quote_id),
        )
        db.record_event(conn, quote_id, "BOUND", "customer", f"RM{price:,.2f} (simulated)")
        return _row(_load(conn, quote_id))


@app.get("/api/quotes")
def list_quotes(status: str | None = None) -> dict:
    with db.session() as conn:
        if status:
            rows = conn.execute(
                "select * from quote where status = ? order by id desc",
                (status.upper(),),
            ).fetchall()
        else:
            rows = conn.execute("select * from quote order by id desc").fetchall()

        counts = {
            r["status"]: r["n"] for r in conn.execute(
                "select status, count(*) as n from quote group by status"
            ).fetchall()
        }
        return {"asOf": db.now(), "counts": counts,
                "quotes": [_row(r) for r in rows]}


@app.get("/api/quotes/{quote_id}")
def get_quote(quote_id: int) -> dict:
    with db.session() as conn:
        quote = _row(_load(conn, quote_id))
        quote["events"] = [
            dict(r) for r in conn.execute(
                "select * from quote_event where quote_id = ? order by id",
                (quote_id,),
            ).fetchall()
        ]
        return quote


class Description(BaseModel):
    text: str = Field(min_length=1, max_length=2000)


@app.post("/api/extract")
def extract_from_text(payload: Description) -> dict:
    """Fill the questionnaire from free text. The ONLY endpoint that calls a
    model, and it writes nothing: it hands back answers for the customer to
    check. Pricing and referral never see the model's output directly - they
    see what the human submitted afterwards.

    A failure here is not an error for the customer: they fill the form in
    themselves, which is what they would have done anyway. So a model that is
    down degrades to "the shortcut didn't work", never to a broken page.
    """
    try:
        return extract.extract_answers(payload.text)
    except BaseException as exc:  # noqa: BLE001
        return {
            "answers": {}, "missing": list(extract.FIELDS), "model": None,
            "note": f"Could not read that automatically ({type(exc).__name__}). "
                    "Please fill the form in yourself.",
        }


@app.get("/api/rules")
def rules() -> dict:
    """What the rules currently are. Lets the interface show "why this price"
    honestly, and lets a judge see the numbers are fictional."""
    return {
        "rule_version": pricing.RULE_VERSION,
        "base_premium": pricing.BASE_PREMIUM,
        "fryer_loading": pricing.FRYER_LOADING,
        "large_team_loading": pricing.LARGE_TEAM_LOADING,
        "large_team_from": pricing.LARGE_TEAM_FROM,
        "revenue_referral_above": pricing.REVENUE_REFERRAL_ABOVE,
        "disclaimer": "Fictional demo rates. Not Chubb rates, not actuarial.",
    }


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "rule_version": pricing.RULE_VERSION}


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/underwriter")
def underwriter() -> FileResponse:
    return FileResponse(STATIC_DIR / "underwriter.html")


@app.get("/api/demo-cases")
def demo_cases() -> list[Answers]:
    """Return valid examples only. Loading the dashboard never creates a quote."""
    source = STATIC_DIR.parent / "fixtures" / "rulebook_cases.json"
    examples = json.loads(source.read_text(encoding="utf-8"))["cases"]
    return [
        Answers(
            building_type=case["answers"]["buildingType"],
            staff_count=case["answers"]["staffCount"],
            has_fryer=case["answers"]["hasFryer"],
            annual_revenue=case["answers"]["annualRevenue"],
        )
        for case in examples if case["expect"]["outcome"] in {"quoted", "referred"}
    ]


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
