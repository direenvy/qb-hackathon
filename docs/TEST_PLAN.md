# Test Plan

## Automated

| Level | Tool | What it covers | Command |
|---|---|---|---|
| Unit | <Vitest / Pytest> | Business rules, validation, calculations | `<cmd>` |
| API / integration | <Supertest / FastAPI TestClient> | Each endpoint: valid input, invalid input, edge cases | `<cmd>` |
| End to end (if time allows) | <Playwright> | The must-have user flow in a real browser | `<cmd>` |
| Lint / types | <ESLint, tsc / Ruff, mypy> | Style and type errors | `<cmd>` |

All of these run in CI on every push and PR.

## Manual checklist: run before the demo

### Core flow
- [ ] Fresh clone → setup → run works by following the README exactly
- [ ] Must-have step 1: <…>
- [ ] Must-have step 2: <…>
- [ ] Must-have step 3: <…>
- [ ] Result is correct for the happy path

### Edge cases
- [ ] Empty / missing required fields show a clear error
- [ ] Invalid values (negative numbers, very long text, special characters) are rejected
- [ ] Backend down / network error shows a friendly message, not a crash
- [ ] Refreshing the page mid-flow doesn't break anything

### Responsive
- [ ] Mobile (375px): no horizontal scroll, all buttons reachable
- [ ] Tablet (768px)
- [ ] Desktop (1440px)
- [ ] Screenshots saved to `docs/screenshots/`

### Security
- [ ] No secrets in the git history (`git log -p | grep -i -E "api[_-]?key|secret|password"`)
- [ ] `.env` is not committed
- [ ] Dependency audit is clean, or the remaining findings are documented

## Test results log

| Time | Tester | Result | Notes / issues raised |
|---|---|---|---|
| | | | |
