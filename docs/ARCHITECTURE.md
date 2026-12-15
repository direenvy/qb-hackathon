# Architecture

## Overview

<Replace once decided.>

```mermaid
flowchart LR
    U[User / Browser] -->|HTTP / JSON| FE[Frontend<br/>responsive UI]
    FE -->|REST API| API[API layer<br/>routing + validation]
    API --> SVC[Service layer<br/>business rules]
    SVC --> DATA[(Data layer<br/>SQLite / JSON seed)]
    SVC -.optional.-> EXT[External API / AI service]
```

## Components

| Component | Responsibility | Tech | Owner |
|---|---|---|---|
| Frontend | Screens, forms, responsive layout | <…> | <name> |
| API layer | HTTP routing, input validation, error mapping | <…> | <name> |
| Service layer | Business rules (the core logic; most tests live here) | <…> | <name> |
| Data layer | Persistence, seed data | <…> | <name> |

## API contract

> Agree on this in the first 20 minutes so frontend and backend can work in parallel.

| Method | Path | Request body | Response | Notes |
|---|---|---|---|---|
| GET | `/api/health` | — | `{ "status": "ok" }` | Smoke test / CI |
| <…> | <…> | <…> | <…> | <…> |

## Data model

```
<Entity>
  id: string
  <field>: <type>
  createdAt: datetime
```

## Key decisions

| Decision | Options considered | Chosen | Why |
|---|---|---|---|
| App shape | Monolith, separate FE/BE, serverless | <…> | <…> |
| Data store | In-memory, JSON, SQLite, Postgres | <…> | <…> |
| <…> | | | |
