# Routemaster Docs

> **AI agents:** this page is a directory. Open only the links your current task needs, never all of them.

Routemaster is a server-rendered web app for service companies. It takes a customer spreadsheet to a timed route for the day: import customers, text each a personal link, collect the days they pick, book them and order the stops. These docs separate what is built from what is planned.

**New here?** Read the [project summary](handoff/project-summary.md), look at the [wireframes](wireframes/README.md), then follow the [reviewer guide](handoff/reviewer-guide.md).

## Directory

### Start Here

| Document | What It Covers |
| --- | --- |
| [Project Summary](handoff/project-summary.md) | The problem, the flow, how it is built and the main risks |
| [Reviewer Guide](handoff/reviewer-guide.md) | A ten-minute review path and the code worth reading |
| [Next Steps](handoff/next-steps.md) | What is waiting on Mason |

### Design and Process

| Document | What It Covers |
| --- | --- |
| [Wireframes](wireframes/README.md) | Screen flow and ten drawn screens |
| [Customer Lifecycle](process/customer-lifecycle.md) | The process from import to route, checked by a test |

### Architecture

| Document | What It Covers |
| --- | --- |
| [System Overview](architecture/system-overview.md) | People, outside services and components |
| [Company Workspaces](architecture/company-workspaces.md) | How several companies share one app, and the limits at scale |
| [Data Flow](architecture/data-flow.md) | How a season, a request and an import move through the app |
| [Deployment](architecture/deployment.md) | Hosting on Render and Supabase |
| [Database ERD](architecture/database-erd.md) | Entity relationship diagram made from the migrations |
| [Database Schema](schemas/schema.md) | Tables and columns |
| [Diagrams](architecture/diagrams/README.md) | Where each diagram lives |
| [Architecture Summary](ARCHITECTURE.md) | The decisions on one page |

### Project Records

| Document | What It Covers |
| --- | --- |
| [Changelog](CHANGELOG.md) | What changed |
| [Contributing](CONTRIBUTING.md) | Branches, commits and the pull request checklist |
| [Security Policy](SECURITY.md) | How to report a vulnerability |

### Decision Records

The [index](adr/README.md) shows each record's status.

| Record | Decision |
| --- | --- |
| [0001](adr/0001-app-type-and-repo-shape.md) | App type and repo shape |
| [0002](adr/0002-language-runtime-and-view-engine.md) | Language, runtime and view engine |
| [0003](adr/0003-package-manager-pnpm.md) | Package manager |
| [0004](adr/0004-mvc-app-pattern.md) | App pattern (MVC) |
| [0005](adr/0005-native-css-with-cascade-layers.md) | CSS approach |
| [0006](adr/0006-ui-style-and-palette.md) | UI style and palette |
| [0007](adr/0007-persistence-postgres-on-supabase.md) | Persistence |
| [0008](adr/0008-schema-as-numbered-sql-migrations.md) | How the schema is defined |
| [0009](adr/0009-spreadsheet-import-and-sync.md) | Spreadsheet import and sync |
| [0010](adr/0010-deployment-and-trust-boundary.md) | Deployment and trust boundary |
| [0011](adr/0011-testing-and-ci.md) | Testing and CI |
| [0012](adr/0012-customer-access-by-link.md) | Customer access by link |
| [0013](adr/0013-route-ordering-and-map-lookups.md) | Route ordering and map lookups |
| [0014](adr/0014-rebooking-and-tentative-bookings.md) | Rebooking and tentative bookings |
| [0015](adr/0015-messenger-handoff-api.md) | Messenger handoff API |
| [0016](adr/0016-person-name-rules.md) | Person name rules |
| [0017](adr/0017-leads-for-unmatched-visitors.md) | Leads for unmatched visitors |
| [0018](adr/0018-companies-and-company-scoped-data.md) | Companies and company-scoped data |
| [0019](adr/0019-product-analytics-and-error-tracking-posthog.md) | Analytics and error tracking |

### API and Integrations

| Document | What It Covers |
| --- | --- |
| [API Overview](api/README.md) | What can be called and how it is authenticated |
| [Endpoints](api/endpoints.md) | Every route by role |
| [Sprinkler Messenger](integrations/sprinkler-messenger.md) | The handoff to the texting app |

### Setup

| Document | What It Covers |
| --- | --- |
| [Local Development](setup/local-development.md) | Running the app and sample data |
| [Environment Variables](setup/environment-variables.md) | Every setting by name |
| [Troubleshooting](setup/troubleshooting.md) | Common startup problems |

### Quality

| Document | What It Covers |
| --- | --- |
| [Test Strategy](qa/test-strategy.md) | Tools, test database and CI |
| [Test Plan](qa/test-plan.md) | What is and is not covered |
| [Accessibility](qa/accessibility.md) | Checks done and color contrast |
| [Performance](qa/performance.md) | Built-in limits and what is still to measure |

### Security

| Document | What It Covers |
| --- | --- |
| [Security Assessment](security/security-assessment.md) | Controls in the code and open items |
| [Threat Model](security/threat-model.md) | Threats and mitigations |
| [Secrets and Configuration](security/secrets-and-configuration.md) | Where secrets live |
| [Dependency Management](security/dependency-management.md) | What is installed and why |

### Operations

| Document | What It Covers |
| --- | --- |
| [Deployment Runbook](operations/deployment-runbook.md) | Deploying and common failures |
| [Rollback Runbook](operations/rollback-runbook.md) | Undoing a bad release |
| [Incident Response](operations/incident-response.md) | What to do when something breaks |

### Product

| Document | What It Covers |
| --- | --- |
| [Known Limitations](product/known-limitations.md) | What the app does not do |
| [Roadmap](product/roadmap.md) | Planned work |
| [Backlog Guidelines](product/backlog-guidelines.md) | Labels and how to write issues |

Agent rules are in [AGENTS.md](../AGENTS.md).
