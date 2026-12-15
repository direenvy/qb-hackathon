# Café Cover

> Chubb Hackathon — Team <Team Name>

## Problem chosen

**Problem B: Quote & Buy**

A café owner wants an insurance price now, but some applications carry risks a rule set should not price on its own. Today the app either guesses a price it shouldn't, or leaves the customer with no answer.

## Short description

Café Cover gives eligible cafés an instant, reproducible demo quote they can buy (simulated) in one click. Applications that hit an underwriting rule go to an underwriter, who accepts, offers another price or declines with a note. The customer reopens their application to see the decision and must explicitly accept any price the underwriter sets before buying.

## Main features

### Must-have (core flow, working end to end)
- [x] Quote form: building type, staff count, fryer yes/no, annual revenue
- [x] Instant, deterministic price for eligible cafés, with a simulated Buy (no payment taken)
- [x] Referral rules with a clear reason shown to the customer; Buy disabled while under review
- [x] Underwriter queue showing the submitted answers and the triggered rule
- [x] Accept / offer another price / decline, each with a required note
- [x] Customer reopens the application by ID and must explicitly accept the underwriter's price before buying
- [x] Records persist across refreshes and server restarts

### Bonus (only once the core is solid)
- [x] Application history log
- [x] Recent applications remembered in the browser
- [ ] Underwriter sign-in

## Underwriting rules

Problem B rulebook **v2026-12-15.1** (fictional demo rates), in [`src/rules.js`](src/rules.js).

1. **Questions:** building type (brick, concrete, wood), staff count (whole number, 0 or more), deep fryer (explicit Yes or No, never defaulted), annual revenue (RM, 0 or more).
2. **Review first:** wood with a fryer (`WOOD_FRYER`), or revenue above RM1,000,000 (`REVENUE_ABOVE_1M`), goes to an underwriter with the matched reasons. No price and no Buy. Review is not a decline.
3. **Otherwise quote:** RM600 a year, plus RM120 for a fryer, plus RM80 for six or more staff. The rule version and itemised breakdown are saved with each quote, so later rule changes don't alter it.

The test cases live in [`fixtures/rulebook_cases.json`](fixtures/rulebook_cases.json). pytest, the Node tests and the demo picker on the customer page all read that one file.

## Demo

- Run locally, see below
- Screenshots: [`docs/screenshots/`](docs/screenshots/)

Demo script (use the demo case buttons above the form):
1. At `/`, pick "Concrete, 3 staff, fryer, RM400k", get the RM720 quote, then Buy.
2. Change only the building to **wood** and quote again: it is referred and Buy is disabled.
3. At `/underwriter`, offer a revised price with a note.
4. Back at `/`, reopen the application by its ID, tick to accept the price, and Buy.
5. Refresh: the record is still there.

## How to run it

### Prerequisites
- Node.js 20+ (no npm packages needed)
- Python 3.10+ with pytest, for the rulebook tests only

### Setup
```bash
git clone <repo-url>
cd qb-hackathon
```

### Run
```bash
npm start
# Customer: http://localhost:3000   Underwriter: http://localhost:3000/underwriter
```

Optional environment variables: `PORT` (default 3000) and `DATA_FILE` (default `data/db.json`).

### Test
```bash
npm test                                   # Node tests
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/pytest                           # rulebook cases against the running API
```

The tests in [`test/acceptance.test.js`](test/acceptance.test.js) cover each PRD acceptance test.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | Plain HTML, CSS and JS in `public/` | Nothing to install or build; two simple pages |
| Backend | Node.js `http` server (`src/server.js`) | No dependencies, easy to run anywhere |
| Data | JSON file, written atomically | Survives refreshes and restarts without a database |
| Testing | `node:test` | Built into Node; tests run against the real HTTP API |
| CI | GitHub Actions | Runs lint and tests on every push and PR |

More detail is in [`docs/PROJECT_QA.md`](docs/PROJECT_QA.md) and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Known limitations

- Prices and rules are demo placeholders, not real rates
- No sign-in: anyone with an application ID can view it, and the underwriter page is open
- Purchases are simulated; no payment is taken
- A single JSON file is fine for a demo but not for concurrent production use
- Next with more time: authentication, an audit trail for underwriters, a real database

## Repository guide

| Path | What it is |
|---|---|
| `src/rules.js` | Validation, referral rules and pricing |
| `src/server.js` | HTTP API, static files and JSON storage |
| `public/` | Customer (`index.html`) and underwriter (`underwriter.html`) pages |
| `test/` | Acceptance tests |
| `docs/AI_JOURNAL.md` | AI working journal: prompts, and what we accepted, challenged or overrode |
| `docs/PROJECT_QA.md` | Answers to the 8 judging questions |
| `docs/ARCHITECTURE.md` | Architecture diagram and decisions |
| `docs/TEAM_PLAN.md` | Roles, timeline, working agreements |
| `docs/TEST_PLAN.md` | Manual and automated test checklist |
| `docs/PRESENTATION.md` | Demo script and slide outline |
| `docs/PROBLEM_SELECTION.md` | How we picked the problem |

## Team

| Name | Role |
|---|---|
| <Name> | Lead + backend |
| <Name> | Frontend |
| <Name> | Quality + docs |
