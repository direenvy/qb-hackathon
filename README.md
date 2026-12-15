# Café Cover

> Chubb Hackathon — Problem B · Quote & Buy

## Problem chosen

**Problem B: Quote & Buy**

Mia is opening a small café and wants insurance. Today she fills in a long
paper form and waits days for a price — even though most cafés are simple
enough to price by rule. The genuinely risky ones, like a deep fryer against a
wooden wall, do need a human. Everything waits behind everything else.

## Short description

Mia answers four questions and gets a price in seconds, with a line-by-line
breakdown of how it was reached. If her café trips a risk rule, she gets no
price at all — the application goes to an underwriter, who sets a price and
writes her a note explaining why. She then chooses whether to buy.

The rules do the easy cases. People do the hard ones. Nobody waits on a queue
they didn't need to be in.

## Main features

### Must-have (core flow, working end to end)
- [x] Customer questionnaire → instant quote, with a "why this price" breakdown
- [x] Pricing rules as a pure, unit-tested module — no UI, no database
- [x] Referral rule: wood + fryer, or revenue above RM1m → underwriter
- [x] Underwriter queue: see the answers and the rule that triggered review
- [x] Accept / decline / counter with a required note the customer reads
- [x] Customer sees the decision and can buy (simulated)
- [x] Append-only history of every step on every quote

### Bonus (only once the core is solid)
- [x] "Why this price?" — the stored factor breakdown, not a recomputation
- [x] AI fills the questionnaire from free text — it fills, a human checks, the rules price
- [ ] Basic and Premium cover side by side

## Demo

Run locally — see below. Both paths are scripted in
[`docs/DEMO.md`](docs/DEMO.md) with exact inputs and expected outputs.

Screenshots: [`docs/screenshots/`](docs/screenshots/)

Select **Underwriter** and **Open dashboard** to search applications,
review referrals and see past decisions. You can also open the
[dashboard directly](http://localhost:5173/underwriter). In an empty
workspace, **Load demo cases** saves six example quotes to the local database.

On the illustrated home page, choose **Get your quote** to use the existing
questionnaire, or **Try this example** under Pricing to load the RM720 example.
**My quotes** opens a saved application by number or from the five most recent
quotes on this device. The footer's **Underwriters** link goes straight to the
dashboard.

## How to run it

### Prerequisites
- Python 3.12+
- Node.js 20+

### Setup and run — two terminals

**Backend** (port 8000):
```bash
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # Windows
# .venv/bin/python -m pip install -r requirements.txt     # macOS / Linux
.venv/Scripts/python -m uvicorn app.main:app --port 8000
```

`requirements.txt` has no AI packages in it. Nothing in the quote path calls a
model, so setup needs no API key and no large dependency tree. The optional
free-text form-fill layer needs `requirements-ai.txt`.

**Frontend** (port 5173):
```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. **No API key is needed.** Nothing in the quote
path calls a model. The optional "describe your café" box uses one — set
`GEMINI_API_KEY` in `.env` and install `requirements-ai.txt` — and without it
that box reports that it is unavailable while everything else works.

### Test
```bash
.venv/Scripts/python -m pytest -q        # 74 tests
.venv/Scripts/python -m ruff check .     # lint, as CI runs it
cd frontend && npm run build             # the frontend compiles
```

### If `pip install` fails with a certificate error

On a network that inspects TLS (some corporate and venue wifi), the venv's own
pip rejects the certificate while the system pip accepts it, because they use
different certificate stores. Install through the system pip instead:

```bash
python -m pip --python ./.venv/Scripts/python.exe install -r requirements.txt
```

Found by cloning this repo fresh and following these instructions.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite + Tailwind v4 | No build ceremony, instant reload, and the whole interface is four files |
| Backend | FastAPI | Validation and API docs come free; `/docs` is a working UI for judging the API |
| Data | SQLite, no ORM | Ships with Python, nothing to install, one file. An ORM costs more in setup than it saves in three hours |
| Testing | pytest | The rules are a pure function, so they test in milliseconds without the app |
| CI | GitHub Actions | Runs ruff and pytest on every push |

## Key decisions

**Referral is decided before pricing.** A referred application never has a
price attached to it, so there is no half-quote in the database for the
interface to leak onto the screen by accident.

**The server owns the lifecycle.** Every response carries `allowedActions`,
and the interface renders those buttons rather than keeping its own copy of
the rules. Buying checks the row, not the button — `curl` a referred quote's
buy endpoint and you still get a 409. A hidden button is not a rule.

**Both prices are kept.** `quoted_price` is what the rules said;
`final_price` is what the underwriter charged. The gap between them is how you
would tell whether the rules are set right — and it costs nothing, because
underwriters deciding cases is the job they already do.

**Every quote stores its rule version.** A price given this morning can still
be explained after the rates change this afternoon.

## Known limitations

- **The rates are invented.** RM600 base, RM120 fryer, RM80 for six or more
  staff. Plausible shapes, not actuarial, not Chubb's. `GET /api/rules`
  returns them with that disclaimer attached.
- **Checkout is simulated.** "Buy" records intent. No payment provider, no
  money, no compliance.
- **No authentication.** Every underwriter action logs as `underwriter`
  rather than a named person. An audit trail is only worth something if it
  names someone — this is the first thing we would add.
- **Four questions, not a real proposal form.** Enough to show the routing.
- **Not load tested**, and SQLite takes one writer at a time, so this is a
  pilot shape rather than a production one.

**The AI is a typing shortcut, not a decision-maker.** `POST /api/extract` is
the only endpoint that calls a model. It fills the questionnaire from free
text, writes nothing, and the customer sees and can change every field before
the rules price it. It never sets a price and never decides a referral. With
no key the box simply does nothing and the form works as before.

**Next:** real auth, and measuring the quoted-vs-final gap over real cases.

## Repository guide

| Path | What it is |
|---|---|
| `PLAN.md` | The user, definition of done, and what we deliberately left out |
| `app/pricing.py` | The rules. Pure function, no database, no network |
| `app/main.py` | The API and the lifecycle |
| `tests/test_pricing.py` | 17 rule tests, including the RM1m boundary |
| `tests/test_api.py` | The two demo paths and every refusal, over real HTTP |
| `frontend/src/` | Customer view, underwriter view, one API client |
| `docs/DEMO.md` | Exact demo inputs and expected outputs |
| `docs/AI_JOURNAL.md` | What we asked AI, and what we accepted or overrode |
| `docs/SCAFFOLD.md` | The generic skeleton imported at the start, and why |

## Team

| Name | Role |
|---|---|
| <Name> | Lead + build |
| <Name> | Frontend review, demo script, screenshots |
| <Name> | Backend review, test review, journal |
