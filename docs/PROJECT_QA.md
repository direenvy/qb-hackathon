# Answers to the 8 Judging Questions

> Draft. Text in `<angle brackets>` is for the team to fill in. The other text is a suggested answer to keep, edit or replace once the problem and stack are chosen.

---

## 1. Team operation: who is doing what

| Member | Primary role | Owns |
|---|---|---|
| <Name> | Team lead + backend | Scope decisions, API, business logic, data model, merging PRs, keeping `main` demo-ready |
| <Name> | Frontend | UI, responsive layout, accessibility |
| <Name> | Quality and docs | Tests, CI, README, AI journal, security checklist, presentation and supporting documents |

We're a team of 3, so roles overlap: during the core build window, everyone works on must-have tickets.

**How we work together:**
- We agree on the API contract (endpoints and request/response shapes) in the first 20 minutes, so frontend and backend can build in parallel against mocks.
- There are short sync check-ins at the 1h, 2h and 2h45 marks (see [`TEAM_PLAN.md`](TEAM_PLAN.md)).
- Each person owns their area, but no one merges their own PR without a second pair of eyes.
- Everyone writes their own AI journal entries as they go.

## 2. Work tracking: how work and progress are tracked

- **GitHub Issues** hold every task. Labels: `must-have`, `bonus`, `bug`, `docs`. One issue = one small deliverable.
- **GitHub Projects board** with columns *To do → In progress → In review → Done*.
- **Branches and PRs:** `feat/<issue#>-short-name`. Each PR references its issue (`Closes #12`), so the board updates automatically.
- **Commits:** small and meaningful, following Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`). The git history doubles as a progress log.
- **Timeboxes:** the must-have flow must be working end to end by the 2h mark. Bonus work starts only after that point.

## 3. Architecture, and why

<Replace with the actual diagram from [`ARCHITECTURE.md`](ARCHITECTURE.md).>

Suggested default for a 3-hour build: **a simple layered client–server app.**

```
[ Browser UI ] --HTTP/JSON--> [ API layer ] --> [ Service / business logic ] --> [ Data layer (SQLite / JSON / in-memory) ]
```

**Why:**
- **Separation of concerns:** UI, business rules and data access are separate, so each can be tested and changed on its own.
- **Parallel work:** a fixed API contract lets frontend and backend developers work at the same time.
- **Testable core:** business logic sits in plain functions or classes with no framework dependency, which makes unit tests fast.
- **Right-sized:** no microservices, queues or cloud infrastructure. That complexity would not pay off in 3 hours and adds demo risk.
- **Easy to extend:** the data layer can be swapped for a real database, and the service layer can call real external APIs later.

## 4. Tech stack, and why

<Fill in once decided. Example below.>

| Layer | Choice | Why |
|---|---|---|
| Frontend | <e.g. React + Vite + TypeScript + Tailwind> | Fast dev server, type safety catches bugs early, Tailwind makes responsive layouts quick |
| Backend | <e.g. FastAPI (Python) or Express (Node/TS)> | Minimal boilerplate; FastAPI gives automatic validation and OpenAPI docs |
| Data | <e.g. SQLite / JSON seed files> | Zero setup, file-based, enough for a demo |
| Testing | <e.g. Vitest / Pytest / Playwright> | Fast, fits the stack, runs in CI |
| CI | GitHub Actions | Free for public repos, runs on every push and PR |

**Selection criteria we used:** team familiarity (most important under time pressure), speed to a working demo, quality of testing tools, and how easy it is to run for the judges.

## 5. Responsive design

- **Mobile-first:** styles are written for small screens first, with breakpoints added for tablet (≥768px) and desktop (≥1024px).
- **Fluid layouts:** CSS Flexbox and Grid with relative units (`rem`, `%`), no fixed pixel widths.
- **Touch-friendly:** tap targets of at least 44×44px, and no hover-only interactions.
- **Tested on:** Chrome DevTools device emulation (iPhone SE, iPad, 1440px desktop) and at least one real phone.
- **Accessibility basics:** semantic HTML, labels on every form field, visible focus states, colour contrast that meets WCAG AA.
- Evidence: screenshots at 3 widths in [`docs/screenshots/`](screenshots/).

## 6. Quality: how we keep code quality high

- **Linting and formatting:** <ESLint + Prettier / Ruff + Black>, enforced in CI, so style is never debated in review.
- **Type safety:** <TypeScript strict mode / Python type hints + Pydantic>.
- **Code review:** every PR needs one approval from another team member before merging to `main`. PR template has a checklist.
- **Small PRs:** each PR focuses on one issue and is easy to review in under 5 minutes.
- **`main` is always demo-ready:** nothing merges unless CI is green.
- **AI output is reviewed like any other code:** nothing AI-generated is merged without a human reading and running it. Decisions are logged in the [AI journal](AI_JOURNAL.md).
- **Definition of done:** works end to end, has tests for the core logic, and the README is updated.

## 7. Automation: what automated tests

- **Unit tests:** business logic and validation rules (the highest-value tests).
- **API / integration tests:** each endpoint returns the right status and shape for valid input, invalid input and edge cases.
- **End-to-end smoke test (if time allows):** <Playwright> walks the must-have user flow in a real browser.
- **CI pipeline** ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)): on every push and PR it runs install → lint → test → build. It fails the PR if anything breaks.
- **Dependency scanning:** Dependabot alerts on vulnerable packages.
- Coverage summary: <x tests, y% coverage of the core logic>.

## 8. Security practices

- **No secrets in the repo:** API keys live in `.env` (git-ignored). `.env.example` documents the required variables. GitHub secret scanning is enabled.
- **Input validation** at the API boundary (<Pydantic / Zod>), so malformed or malicious input is rejected early.
- **Output encoding:** we rely on the framework's automatic escaping and never inject raw HTML, which prevents XSS.
- **Parameterised queries / ORM:** no string-built SQL, which prevents SQL injection.
- **Least privilege:** CORS limited to the frontend origin, and API errors do not leak stack traces.
- **Dependencies:** pinned versions, a lock file committed, `npm audit` / `pip-audit` run in CI, and Dependabot enabled.
- **Sensitive data:** <if the domain involves personal or insurance data: only synthetic/mock data is used, and no real PII>.
- **Known gaps (honest):** <e.g. no real authentication in the demo>. These are listed in the README under Known limitations.
- See [`SECURITY.md`](../SECURITY.md).
