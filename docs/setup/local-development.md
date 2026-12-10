# Local Development

Use `pnpm dev` while coding. It restarts the server when files in `src/` or `public/` change, and the open page reloads after the restart. `pnpm start` is the production command: no watch, and it does not load `.env`.

## Prerequisites

- Node 24 (pinned in `.node-version`)
- pnpm (never npm)
- A local PostgreSQL with two databases: one for development and a throwaway one for tests

## Commands

```bash
createdb routemaster
createdb routemaster_test
pnpm install
pnpm migrate
pnpm seed
pnpm lint
pnpm test
pnpm dev
pnpm start
```

- `pnpm dev` runs `node --watch` on `src/server.js`, loads `.env` when that file exists, and sets `NODE_ENV=development` for that process so a production value in `.env` cannot disable the reload. It listens on `PORT` (default 3000), bound to `0.0.0.0`. Pages include a development-only script that polls `/__dev/boot` and reloads the tab when the server process restarts. `pnpm start` and a production `NODE_ENV` omit the script and that route. Production is matched after trim and case-fold, so `Production` or padded values count.
- `pnpm start` runs `node src/server.js` with no watch. Render uses this. It needs `DATABASE_URL` and `SESSION_SECRET` in the process environment.
- There is no build step.
- Create a local `.env` (git-ignored) with `DATABASE_URL`, `TEST_DATABASE_URL` and `SESSION_SECRET`; see `.env.example`. To send password-reset email locally, also set `PASSWORD_RESET_RESEND_API_KEY`, `EMAIL_FROM` and `APP_BASE_URL` (`http://localhost:3000`). `pnpm dev`, `pnpm migrate`, `pnpm seed`, and `pnpm test` load it with `--env-file`.
- `pnpm migrate` applies new files from `migrations/` to `DATABASE_URL`. Running it twice applies nothing the second time.
- `pnpm seed` creates `owner@example.com`, `dispatcher@example.com` and `customer@example.com` using `SEED_PASSWORD`; running it again skips existing accounts.
- `pnpm seed:test` fills the local test database (`TEST_DATABASE_URL`) with sample data: it applies the migrations, creates the three accounts, then adds 8 made-up customers, two areas with days, requests in every status, and a built route for tomorrow. Dates are relative to today. Running it again does nothing; `pnpm seed:test --reset` drops everything in that database first. It refuses to run unless `TEST_DATABASE_URL` is set and differs from `DATABASE_URL`. `pnpm dev:test` runs the app like `pnpm dev` but against that database instead of `DATABASE_URL`. Sign in with the seeded accounts and `SEED_PASSWORD`; the sample route is for tomorrow.
- `pnpm link:create <user email or customer id>` prints a magic link for local testing (set `BASE_URL` to change the host).
- `/` lists the companies. The first company's scheduling page is `/w/tuft-sprinkler-blowouts/schedule`.
- CI (`.github/workflows/ci.yml`) runs a frozen install, lint, and test on pull requests and pushes to `main`. The workflow starts a `postgres:16` service and sets `TEST_DATABASE_URL`.

## Seeded Route Locations

The eight sample customers have fictional identities and 555 phone numbers, but their properties use real public venues in Idaho Falls. Willow Creek and Heron Landing are sample area labels for the downtown and southern Idaho Falls clusters, respectively; the southern cluster includes Tautphaus Park and nearby venues. Property notes identify these as test locations, not actual service accounts for the venues.

| Sample Area | Public Location | Address in Idaho Falls, ID 83402 |
| --- | --- | --- |
| Willow Creek | [Idaho Falls Public Library](https://www.ifpl.org/) | 457 W Broadway St |
| Willow Creek | [Colonial Theater](https://www.idahofallsarts.org/) | 450 A St |
| Willow Creek | [Museum of Idaho](https://museumofidaho.org/) | 200 N Eastern Ave |
| Willow Creek | [The Art Museum of Eastern Idaho](https://www.theartmuseum.org/past-exhibits) | 300 S Capital Ave |
| Heron Landing | [Idaho Falls Zoo](https://idahofallsidaho.gov/855/Contact) | 2940 Carnival Way |
| Heron Landing | [Senior Citizens Community Center](https://www.ifsccc.org/contact-us) | 535 W 21st St |
| Heron Landing | [Joe Marmo / Wayne Lehto Ice Arena](https://www.idahofallsidaho.gov/785/Ice-Arena) | 390 Rogers St |
| Heron Landing | [Tautphaus Park](https://www.idahofallsidaho.gov/Calendar.aspx?EID=3672) | 2800 S Boulevard |

The route starts at [City Hall, 308 Constitution Way, Idaho Falls, ID 83402](https://www.idahofallsidaho.gov/376/City-Clerk). Addresses and fixed map points were checked on 2026-12-04 through the listed venue pages and the app's OpenStreetMap Nominatim lookup. Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Seeding stores these map points without network calls. Rebuilding a route still uses the normal geocoder for its starting address and needs network access. Map links contain the real street addresses. Existing seeded data is not overwritten by rerunning `pnpm seed:test`; `pnpm seed:test --reset` recreates the entire disposable test database with the updated fixtures.

## Database

Tests use only the database in `TEST_DATABASE_URL`. See [ADR 0011](../adr/0011-testing-and-ci.md). Each test file makes and drops its own schema inside that database, so `pnpm seed:test` data in the `public` schema is not touched by `pnpm test`.

To create the database the first time: `createdb routemaster_test`.

## Resend MCP in Codex

The Resend MCP server is registered in Codex at the official endpoint `https://mcp.resend.com/mcp` and uses OAuth. Future agents can use that account-level Codex connection when available; do not add OAuth credentials, tokens, or private callback URLs to this repository. The MCP connection is for Resend tooling and does not configure email sending in the Routemaster app. See [email provider setup](environment-variables.md#email-provider) for the app's provider status and sender limitations.
