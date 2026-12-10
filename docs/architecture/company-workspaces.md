# Company Workspaces

Several service companies can use one Routemaster deployment, each with its own staff, customers, requests, routes and settings. The code and database call the unit a **company**; the [roadmap](../product/roadmap.md#branded-business-workspaces) calls it a workspace. The design and its alternatives are in [ADR 0018](../adr/0018-companies-and-company-scoped-data.md).

## The Big Picture

One app and one database serve every company. Each company's rows are tagged with its `company_id`. The company names below are examples.

```mermaid
flowchart TB
  subgraph A["Company 1"]
    A1["Staff and customers"]
    A2["Public pages at /w/tuft-sprinkler-blowouts"]
  end
  subgraph B["Company 2"]
    B1["Staff and customers"]
    B2["Public pages at /w/acme-lawn"]
  end
  subgraph C["Company 3"]
    C1["Staff and customers"]
    C2["Public pages at /w/green-co"]
  end
  A --> App["One Express app on Render"]
  B --> App
  C --> App
  App -->|every query names a company| DB[("One PostgreSQL database")]
```

## How a Request Finds Its Company

The front page at `/` belongs to no company and lists them all. On every other page the company comes from who is signed in or which token or address was used. It is never read from a form field.

```mermaid
flowchart LR
  Staff["Signed-in user"] -->|session| Id["company_id"]
  Link["Personal link"] -->|link's customer| Id
  Msg["Messenger batch token"] -->|batch row| Id
  Slug["/w/slug page"] -->|companies.slug| Id
  Old["Old address, such as /contact"] -->|redirects to the first company's slug| Slug
  Id --> Query["Scoped query"]
```

A form that was already open on an old address still posts there and belongs to the first company. A signed-in page with no company on its session raises an error instead of falling back to the first company (`src/utils/company.js`). An unknown slug is a 404.

## Who Owns What

```mermaid
flowchart TB
  Co["companies"] --> U["users, audit_log, app_settings"]
  Co --> Cu["customers, leads"]
  Co --> W["service_types, subdivisions (areas)"]
  Co --> J["service_requests, routes"]
  Co --> O["import, link and Messenger batches, contact_messages"]
  Cu --> P["properties, access_links"]
  W --> D["area_days"]
  J --> S["route_stops, reviews, status_history"]
  O --> R["messenger_batch_recipients"]
```

| Kind | Tables |
| --- | --- |
| Carry `company_id` | `users`, `customers`, `leads`, `subdivisions`, `service_types`, `service_requests`, `routes`, `import_batches`, `import_mappings`, `link_batches`, `messenger_batches`, `contact_messages`, `app_settings`, `audit_log` |
| Reached through a parent | `properties`, `access_links`, `area_days`, `route_stops`, `reviews`, `status_history`, `messenger_batch_recipients` |
| Shared by every company | `roles`, `request_statuses` |

Names that must be unique are unique per company, so two companies can both have an area called "Oak Park" or a route on the same day. Column details are in the [database ERD](database-erd.md).

## What Keeps Companies Apart

- Models take a `companyId` and filter on it.
- `company_id` has no default, so an insert that forgets it fails instead of landing in the first company (migration 033).
- For a request's customer and lead, the foreign key includes the company, so the database refuses a cross-company link (migration 030).
- `tests/companyIsolation.test.js` and `tests/companyPages.test.js` check that one company cannot read or change another's data.

## Adding a Company

An operator with database access runs the script, first as a dry run. It creates the company, its owner login and any services in one transaction.

```bash
OWNER_PASSWORD=... pnpm company:create --name "Acme Lawn" --slug acme-lawn --owner-email owner@example.com --dry-run
```

## Limits at a Larger Scale

| Limit | What It Means | Possible Next Step |
| --- | --- | --- |
| Separation is mostly in application code | A query that forgets its filter could read another company's rows; the database does not use row-level security | Row-level security, and company-aware foreign keys on the remaining links |
| One database and one service | A busy company or an outage affects all of them; no load testing has been done | Measure first ([performance](../qa/performance.md)) |
| Rate limits are per IP address and in memory | They are not per company and reset on restart | A shared rate-limit store |
| Bulk customer deletes lock the whole table | Two companies' bulk deletes wait for each other | A narrower lock |
| An email address is unique across the app | One login belongs to one company | Memberships between users and companies |
| Some settings are server-wide | `SERVICE_STATE` (added to every map lookup), `ROUTE_START_ADDRESS` and `EMAIL_FROM` are shared | Move them into per-company settings |
| Some wording is not per company | The default text messages say "sprinkler service" | Per-company templates |
| Every company is listed on `/` | A test or inactive company shows to the public | A "listed" column, which needs a migration |
| No self-service | No sign-up, custom branding, billing or operator role | On the [roadmap](../product/roadmap.md#branded-business-workspaces) |
