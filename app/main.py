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

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from . import db, pricing

STATIC_DIR = Path(__file__).resolve().parent.parent / "static"

# A quote may be bought only from one of these.
BUYABLE = {"QUOTED", "OFFERED"}
TERMINAL = {"BOUND", "DECLINED"}
# Recorded as who decided. There is no sign-in yet, so it is fixed here rather
# than taken from the request (see Known limitations in the README).
UNDERWRITER = "underwriter"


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


@app.exception_handler(RequestValidationError)
async def _validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    """The default 422 echoes each bad input back. A NaN or Infinity cannot be
    written as JSON, so that echo turned a refused request into a 500. Say
    which field and why; leave the raw value out."""
    return JSONResponse(status_code=422, content={"detail": [
        {"type": e.get("type"), "loc": list(e.get("loc", ())), "msg": e.get("msg")}
        for e in exc.errors()
    ]})


# --- request bodies -------------------------------------------------------

class Answers(BaseModel):
    # Every question is required and none has a default. A default here would
    # quietly answer for the customer: a wooden café that skipped the fryer
    # question would be priced as fryer-free instead of going to review.
    building_type: str
    staff_count: int = Field(ge=0)
    has_fryer: bool
    annual_revenue: float = Field(ge=0)


class Purchase(BaseModel):
    # An underwriter's price is not the price the customer asked for, so the
    # PRD requires them to accept it explicitly. Not needed for an auto-quote.
    accept_offer: bool = False


# The most an underwriter may set. Far above any rulebook price; it is there
# to stop a typo (or 1e300) becoming an offer the customer can buy.
MAX_OFFER = 100_000


class Decision(BaseModel):
    action: str  # accept | decline | counter
    # Required for accept and counter. A real, finite number above zero:
    # NaN, infinity, zero and negatives are all refused, so nothing can be
    # offered for free, for less than free, or for no price at all.
    price: float | None = Field(default=None, gt=0, le=MAX_OFFER, allow_inf_nan=False)
    # Always required: the customer sees it. Blank or spaces-only is refused.
    note: str = Field(min_length=1)
    # No `actor` field: who decided is not the caller's to claim. Anything
    # sent as `actor` is ignored and the event is recorded as "underwriter".

    @field_validator("note")
    @classmethod
    def _note_has_words(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("the note must say something; the customer reads it")
        return v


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
    if action in ("accept", "counter") and payload.price is None:
        raise HTTPException(status_code=422, detail=f"{action} needs the price to offer")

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

        conn.execute(
            "update quote set status = ?, decided_at = ?, decided_by = ?,"
            " final_price = ?, note = ? where id = ?",
            (status, db.now(), UNDERWRITER, final_price, payload.note, quote_id),
        )
        db.record_event(
            conn, quote_id, action.upper(), UNDERWRITER,
            f"RM{final_price:,.2f} - {payload.note}" if final_price is not None
            else payload.note,
        )
        return _row(_load(conn, quote_id))


@app.post("/api/quotes/{quote_id}/buy")
def buy(quote_id: int, payload: Purchase | None = None) -> dict:
    """SIMULATED. Records intent; no payment is taken and none is integrated."""
    payload = payload or Purchase()
    with db.session() as conn:
        row = _load(conn, quote_id)
        if row["status"] not in BUYABLE:
            raise _conflict(
                row["status"],
                "A quote can only be bought while it has a valid offer, and "
                f"this one is {row['status']}",
            )
        if row["status"] == "OFFERED" and not payload.accept_offer:
            raise _conflict(
                row["status"],
                "This price was set by an underwriter: accept it explicitly "
                "(accept_offer: true) before buying",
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


DEMO_CASES_FILE = Path(__file__).resolve().parent.parent / "fixtures" / "rulebook_cases.json"


@app.get("/api/demo-cases")
def demo_cases() -> dict:
    """The rulebook test cases, served as-is so the demo can use exactly what
    tests/test_rulebook_cases.py proves."""
    return json.loads(DEMO_CASES_FILE.read_text())


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "rule_version": pricing.RULE_VERSION}


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
