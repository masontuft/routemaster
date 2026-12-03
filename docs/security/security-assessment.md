# Security Assessment

Scope: the repository on the current `main` branch. The Express server is built and covered by tests. Mason reported on 2026-11-02 that it is deployed on Render and `/health` responds through the Supabase session pooler. Findings lists the test-database guard's remaining limits.

## Data classification

Stored in Postgres: customer names, phones, and addresses; password hashes; session rows; service requests; reviews; contact messages. Payment records are not stored. Mason's real spreadsheet holds real customer data and must never be committed.

## Controls

| Area | What the code does |
| --- | --- |
| Authentication | bcrypt hashes, `express-session`, Postgres store via `connect-pg-simple` ([ADR 0010](../adr/0010-deployment-and-trust-boundary.md)) |
| Access control | `requireRole` on `/admin` (owner), `/staff` (owner and dispatcher), and `/requests` and `/properties` (customer). HTTP tests cover denied cases. Deleting a review is owner-only. |
| Injection | Models use parameterized `pg` queries |
| Input | Server-side validation; EJS `<%=` escaping |
| Import | Owner only, CSRF, shared per-IP limit, and `no-store`. `src/import/` checks a Google Sheets link, builds a fixed `docs.google.com` export URL, caps the download, refuses oversized zips, and parses `.xlsx` with ExcelJS. Only the sheet id travels between steps. Confirming recomputes the plan inside one transaction under an advisory lock and refuses if it differs from the preview. Tested with a mocked network. No upload yet ([ADR 0009](../adr/0009-spreadsheet-import-and-sync.md), [#33](https://github.com/masontuft/routemaster/issues/33)) |
| Cookies | `httpOnly`, `sameSite: "lax"`, and `secure` when `NODE_ENV` is exactly `production` (`src/middleware/session.js`) |
| CSRF | `csrf-sync` synchronizer token. `src/app.js` runs `src/middleware/csrf.js` on every request. The token is read from the `_csrf` field. A post without a token returns 403 in tests. |
| Session fixation | Session ID regenerated at register and login; tested |
| Link tokens | 32 random bytes, only the SHA-256 hash stored, expiring and revocable; GET changes nothing; tested |
| Password-reset tokens | Signed, expire after 30 minutes, are bound to the user's current email and password hash, and do not change state on GET. A successful reset changes the hash and invalidates the token, then ends every session. |
| Request ownership | Every customer query filters by the session's customer id; another customer's request returns 404; tested |
| Account enumeration | Login uses the same message for unknown email and wrong password; password-reset requests use a generic response for every address. Timing has not been assessed. |

## Spam protection

Reviews, contact and both generic scheduling steps include a hidden `website` field and reject a filled or malformed value with 403 before the submission handler runs. The shared routers also cover company-specific contact and scheduling pages. An empty or missing value is accepted so already-open forms continue working. The field is hidden from assistive technology and keyboard navigation and has autocomplete disabled. This is a basic filter: bots can omit it. Existing CSRF, ownership checks and per-IP limits still apply; no CAPTCHA service is configured ([issue 36](https://github.com/masontuft/routemaster/issues/36)).

## Open

Dependency audit and secret scanning are not wired ([#26](https://github.com/masontuft/routemaster/issues/26)). An `express-rate-limit` per-IP limiter (in-memory store) covers login, magic-link redemption, the generic `/schedule` posts, and the contact form. It is per instance and resets on restart. Magic links are bearer tokens (ADR 0012). Reviews have no per-IP limiter, and CAPTCHA remains optional future work ([roadmap](../product/roadmap.md#spam-control)). The Secure cookie behind Render's proxy was not part of the 2026-11-02 deploy report. `src/app.js` sets `trust proxy` to 1. See Findings for the test-database guard.

## Findings

The test-database guard refuses a missing `TEST_DATABASE_URL`, a value that is not a `postgres://` or `postgresql://` URL, and a URL that names the same host, port, and database as `DATABASE_URL`. `localhost`, `127.0.0.1`, and `::1` (including bracketed `[::1]`) count as the same host. User, password, and parameters such as `sslmode` are ignored, so those differences cannot point tests at the real database.

`minimatch` is overridden to `^11.0.1` in `pnpm-workspace.yaml`, so the ESLint 10 tree is not on the release named by [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249). Remove that override once ESLint depends on a patched `minimatch`. See [dependency management](dependency-management.md).

Still open:

- Hostnames are not resolved. Hosts other than `localhost`, `127.0.0.1`, and `::1` are compared as written. Keyword/value connection strings are rejected.
- Secret scanning is not wired ([#26](https://github.com/masontuft/routemaster/issues/26)).
