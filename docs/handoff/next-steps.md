# Next Steps

The core application is built: authentication, service requests, imports, rebooking, route building, Sprinkler Messenger handoff, company-scoped data and public company pages are in the repo. The current schema is migrations 001 through 036. CI runs lint and the Node test suite against PostgreSQL 16. This page orders the remaining work; the [roadmap](../product/roadmap.md) remains the source of product priorities.

## Pick Up Next

- Finish the roadmap's **Now** item: add more Sprinkler Messenger placeholders and a small picker on the batch screen. Before implementation, Mason needs to choose the first placeholder set and the missing-value behavior for each one. A focused first slice could include first name, street address, area and company name; booking deadline should wait until its source and fallback are defined.
- If email-change confirmation should be built next, add `agent-ready` to [issue 103](https://github.com/masontuft/routemaster/issues/103). The label authorizes automated work; there is no separate acceptance-criteria approval step. The intended behavior is to keep the current login email active until the user confirms a single-use link sent to the proposed address.
- Add the boot smoke test from [ADR 0011](../adr/0011-testing-and-ci.md). Unit and HTTP tests already cover `/health`; the missing piece is starting the built application in CI and verifying that the running server returns 200.

## Owner Actions

- Confirm the public security contact and the course README and commit-count requirements in [issue 30](https://github.com/masontuft/routemaster/issues/30).
- Review the private CodeQL alert described in [issue 28](https://github.com/masontuft/routemaster/issues/28). Dismiss it with a reason if it is obsolete, or provide the current alert details so an agent can reproduce and fix it.
- Create the GitHub `security` label or decide not to use it ([issue 25](https://github.com/masontuft/routemaster/issues/25)). The issue template cannot safely reference the label until it exists.
- Supply real About-page and footer copy before [issue 24](https://github.com/masontuft/routemaster/issues/24) is implemented. Agents must not invent business facts, contact details, statistics or testimonials.
- Decide which GitHub security features to enable: secret scanning and push protection, Dependabot alerts or updates, and private vulnerability reporting ([issue 26](https://github.com/masontuft/routemaster/issues/26)).

As of 2026-12-01, issues 24, 25, 28 and 30 have `agent-ready`, but each still needs one of the owner actions above. The label authorizes work, but it cannot supply missing business facts, inspect a private alert or make an owner-only repository decision.

## Deployment and Data Checks

- Before the next production deployment, compare the live migration table with migrations 001 through 036. Run `pnpm migrate:test` first and run it again expecting "Nothing to apply to the test database." Only Mason runs `pnpm migrate` against `DATABASE_URL`; Render also runs it during deployment.
- Configure `PASSWORD_RESET_RESEND_API_KEY`, `INVITE_RESEND_API_KEY`, `EMAIL_FROM` and `APP_BASE_URL` to enable password-reset and staff-invitation email. Keep keys out of the repository and scope each key to the verified sender domain. See [email provider setup](../setup/environment-variables.md#email-provider).
- Try the route builder once with real addresses and the production Maps key. Automated tests use fake map responses, so record addresses that are not found and verify the route start setting.
- Create a second company with `pnpm company:create --dry-run` first, then verify its `/w/<slug>` public pages and company isolation with representative data.
- Sync the FigJam ERD with the migration-generated diagram after migration 036. The checked-in diagrams were regenerated, but the ledger records that the FigJam copy was not updated after the company phone column was added.

## Backlog Cleanup

- [Issue 37](https://github.com/masontuft/routemaster/issues/37) still says the Messenger integration is unbuilt. The bulk-send flow is shipped and production-tested; close the issue or rewrite it around the remaining Messenger work: Android testing, preserving edited text after the app is killed, universal links, and later consent or opt-out handling.
- [Issue 33](https://github.com/masontuft/routemaster/issues/33) still says the Google Sheet fetch and ExcelJS choice are blocked. The public-sheet import is built and ExcelJS 4.4.0 is installed. Rewrite it as a focused `.xlsx` upload decision, including upload limits and whether a streaming parser or worker is required.
- [Issue 93](https://github.com/masontuft/routemaster/issues/93) is positive feedback rather than actionable work; close it after acknowledging the author.
- Keep [issue 90](https://github.com/masontuft/routemaster/issues/90) as low-priority style debt unless inconsistent import aliases are causing real confusion.
- Spam control ([issue 36](https://github.com/masontuft/routemaster/issues/36)), technician logins, property type, visit frequency, season settings and branded-workspace customization remain **Next** or **Later** roadmap work. Do not pull them ahead of the **Now** Messenger item without a product decision.

## Import Follow-Ups

The public Google Sheet import is built end to end: tab list, mapping, preview, and an atomic, hash-guarded confirmed write that is safe to repeat. Remaining independent slices are `.xlsx` upload, a picker for distinct status values, displaying imported amounts, and undoing an import batch. Keep each slice small enough for one pull request and update [ADR 0009](../adr/0009-spreadsheet-import-and-sync.md) when a choice changes its recorded design.
