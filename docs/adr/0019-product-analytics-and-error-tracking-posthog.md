# ADR 0019: Product Analytics and Error Tracking with PostHog

## Status

Proposed. Mason set up PostHog on 2026-12-01 and chose, in review, what is left out of what it receives (below). It stays Proposed until the first production events have been looked at in PostHog and Mason has confirmed what he sees matches this ADR.

## Date

2026-12-01

## Context

Routemaster had no way to see which parts of the process are used, or to hear about an unhandled server error other than from a user. Mason added the server-side PostHog SDK (`posthog-node`) to capture a small set of product events and unhandled exceptions. The app is server-rendered ([ADR 0002](0002-language-runtime-and-view-engine.md)), so the SDK runs in the Express process; no PostHog script is added to any page.

Sending anything to a third party widens the trust boundary in [ADR 0010](0010-deployment-and-trust-boundary.md). The app handles customer names, phones and addresses, and puts secrets in URL paths (password reset, staff invitation, customer links, the Messenger batch API). The SDK's request-context helper attaches the full URL, query string, client IP and user agent to every event and exception, so left alone it would send those secrets to PostHog.

## Decision drivers

- No customer data, secret or login email leaves the app.
- Analytics must never break or slow a request, and must be off when not configured (tests, local runs without a token).
- One repository, one Render service ([ADR 0010](0010-deployment-and-trust-boundary.md)); no new service to run.
- A future secret-bearing route must not leak by accident.

## Decision

- **Server-side only.** `src/posthog.js` builds one client from `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST`. With either missing the client is `null` and every call site uses `posthog?.`, so nothing is sent and nothing fails.
- **Identity is the numeric user id.** `distinctId` is `String(user.id)`, set from the session on every request after the session middleware, and by the login and registration handlers. A customer who reaches the app only through a link has no user id and is not identified.
- **Person properties are an allowlist** (`src/utils/posthogIdentity.js`): `role` and `company_id`. The email, name, phone and address are never sent.
- **Events are named for what happened, with counts and ids only:** `account_registered`, `user_logged_in`, `service_request_created` / `_updated` / `_cancelled` / `_confirmed`, `review_saved` / `_removed`, `spreadsheet_import_completed`, `scheduling_link_batch_created`, `messenger_batch_staged` / `_restaged`, `rebooking_links_created`, `route_plan_built`. Events that depend on a database change fire only when the model reports the change happened. No event carries a name, phone, address, note or review text.
- **Everything is scrubbed before it is sent** (`beforeSend` in `src/utils/posthogScrub.js`): the query string and fragment are removed from `$current_url`, `$request_path` and `$pathname`; the token segment of `/reset-password/:token`, `/staff-invite/:token`, `/l/:token` and `/api/messenger/batches/:token` is replaced with `:token`; and `$ip` is deleted. A test reads `src/routes` and fails when a `:token` route is not covered.
- **Unhandled exceptions** are captured with `setupExpressErrorHandler`, placed before the app's own error handler, and `enableExceptionAutocapture`.
- **Shutdown flushes the queue.** On SIGINT or SIGTERM the server stops accepting connections, waits up to three seconds for PostHog to send what is queued, then exits 0. A shutdown that does not finish in three seconds exits 1.

## Alternatives considered

- **The browser snippet (`posthog-js`).** Rejected: it would see page content and form fields on pages full of customer data, and adds a script to the Content-Security-Policy.
- **Logs through OpenTelemetry.** Built in the first setup and removed: it added three dependencies to send two start and stop messages.
- **Sending the email as a person property** to find a user in PostHog. Rejected: it is personal data and the numeric id already identifies the person to the people who can look it up in the database.
- **Dropping the request-context helper.** Rejected: the error handler builds the same URL from the request, so exceptions would leak anyway, and error tracking is the point.
- **Passing the client into `createApp` to test every `capture` call.** Deferred: it touches nine controllers for little confidence. The scrubber and the identity allowlist, where a mistake leaks data, are tested directly.

## Consequences

- PostHog (a third party) receives events with the user id, role and company id, request methods and masked paths, user agents and exception traces. The host (`us.i.posthog.com` or the EU one) decides where it is stored.
- An exception message or stack that itself contains a secret or personal value is not scrubbed. No such message is known; new errors that interpolate user input should be reviewed.
- Only the first request of a visitor with no session has no user id; an exception then is personless.
- `posthog-node` joins the production dependencies ([dependency management](../security/dependency-management.md)).
- Production needs `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` set on Render. The token is a public project key, not a secret, but is kept in the environment like the rest.
- `pnpm test` blanks both variables so the test suite never sends events, even when `.env` holds real values; `tests/posthog.test.js` fails if the client exists during a test run. `pnpm dev` and `pnpm dev:test` still send events to the same project, so local use shows up there.
- Open: whether a customer who signed in by link should get an identity, and a retention period for events in PostHog. Both are `TODO (Mason)`.

## References

- `node_modules/posthog-node/dist/extensions/express.mjs` was read: it shows the request-context helper sets `$current_url`, `$request_method`, `$request_path`, `$user_agent` and `$ip`, and that the error handler builds the same data.
- PostHog's own documentation pages were not opened when this ADR was written; the SDK's type definitions in `node_modules/posthog-node/dist/types.d.ts` were the source for `beforeSend`.
- [ADR 0010](0010-deployment-and-trust-boundary.md), [environment variables](../setup/environment-variables.md).
