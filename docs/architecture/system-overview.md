# System Overview

Routemaster is one server-rendered Express app with a PostgreSQL database. Mason reported on 2026-11-02 that it is deployed as a Render web service and that `/health` responds through the Supabase session pooler.

## System Context

```mermaid
flowchart LR
  C[Customer] --> B[Browser]
  S[Owner and dispatcher] --> B
  B -- TLS --> R[Render web service: Express + EJS]
  R -- TLS --> D[(Supabase PostgreSQL)]
  R --> G[Google Sheets export]
  R --> M[Google Maps and OpenStreetMap lookups]
  R --> E[Resend email]
  R --> P[PostHog analytics]
  B -. masked session replay .-> P
  A[Sprinkler Messenger on a phone] -- batch token --> R
```

- **People:** customers book and track service and leave reviews. Dispatchers work requests, plan days and build routes. The owner also imports spreadsheets, manages users and services, and changes settings.
- **Data store:** PostgreSQL through `DATABASE_URL`, including sessions. Each company's rows are kept apart ([ADR 0018](../adr/0018-companies-and-company-scoped-data.md)).
- **Outside services:** the Google Sheet import reads a public link; map lookups send addresses only; Resend sends password-reset and staff-invitation email; PostHog receives scrubbed events and masked recordings when configured ([ADR 0019](../adr/0019-product-analytics-and-error-tracking-posthog.md)).
- **Trust boundaries:** each arrow leaving the app is one. See the [threat model](../security/threat-model.md).

## Components

```mermaid
flowchart TB
  Req[Request] --> Routes["routes/"]
  Routes --> MW["middleware/ session, CSRF, roles"]
  MW --> Ctl["controllers/"]
  Ctl --> Mod["models/ SQL via pg"]
  Mod --> DB[(PostgreSQL)]
  Ctl --> Views["views/ EJS"]
  Ctl --> Svc["import/, routing/, geocoding/, email/"]
  MW -. errors .-> Err[global error handler]
```

A request passes `routes/` and `middleware/`, then a controller. Controllers call models for data, use the service folders for outside work, and render EJS views. One global error handler catches failures. See [ADR 0004](../adr/0004-mvc-app-pattern.md).
