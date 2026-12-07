# Test Plan

`pnpm test` ran 835 tests with 835 passing on 2026-12-07, on commit `9a710e9` against a local PostgreSQL test database. `pnpm lint` reported no errors and one warning in `tests/auth.test.js`. Test files are in `tests/`; the approach is in [test strategy](test-strategy.md).

## Covered

| Area | Example test files |
| --- | --- |
| Sign-in, accounts and invitations | `auth.test.js`, `account.test.js`, `staffInvitation.test.js`, `email.test.js` |
| Roles, CSRF, spam field and security events | `middleware/`, `utils/permissions.test.js`, `audit.test.js` |
| Service requests and statuses | `requests.test.js`, `staff.test.js`, `utils/transitions.test.js` |
| Spreadsheet import | `import.test.js`, `import/`, `importBatch.test.js` |
| Areas, service days and calendar | `areas.test.js`, `areasCalendar.test.js`, `areaRequests.test.js` |
| Links, rebooking and tentative bookings | `linkBatch.test.js`, `rebooking.test.js`, `tentative.test.js` |
| Day board and routes | `dayBoard.test.js`, `routePlans.test.js`, `routing/engine.test.js`, `geocoding/` |
| Sprinkler Messenger | `messengerBatch.test.js`, `messengerBatchPages.test.js`, `messengerApi.test.js` |
| Company data isolation | `companyIsolation.test.js`, `companyPages.test.js` |
| Reviews, contact, deleting customers | `reviews.test.js`, `contact.test.js`, `customerDelete.test.js`, `customerClear.test.js` |
| Analytics and session replay scrubbing | `posthog.test.js`, `replayScript.test.js`, `replayAssets.test.js` |
| Migrations and documents that can drift | `db/`, `schemaDocs.test.js`, `processDoc.test.js` |

## Not Covered

- No browser end-to-end tests. Playwright is planned ([ADR 0011](../adr/0011-testing-and-ci.md)).
- Session cookie flags (`httpOnly`, `Secure`, `SameSite`) are set in `src/middleware/session.js` and have no assertion in the tests.
- Map lookups and Google Sheet downloads use stand-ins, not the live services.
- No coverage percentage has been measured.
