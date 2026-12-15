# ADR 0019: Product Analytics, Error Tracking and Session Replay with PostHog

## Status

Proposed. Mason set up PostHog on 2026-12-01 and chose, in review, what is left out of what it receives (below). Amended 2026-12-04 to add session replay, which reverses the earlier rejection of a browser SDK. It stays Proposed until the first production events and recordings have been looked at in PostHog and Mason has confirmed what he sees matches this ADR.

## Date

2026-12-01

## Context

Routemaster had no way to see which parts of the process are used, or to hear about an unhandled server error other than from a user. Mason added the server-side PostHog SDK (`posthog-node`) to capture a small set of product events and unhandled exceptions. The app is server-rendered ([ADR 0002](0002-language-runtime-and-view-engine.md)), so that SDK runs in the Express process and at first no PostHog script was added to any page. Session replay needs a script in the page, so on 2026-12-04 Mason approved adding the browser SDK (`posthog-js`) for replay only, on public, signed-in customer and staff pages, with the risky pages left out.

Sending anything to a third party widens the trust boundary in [ADR 0010](0010-deployment-and-trust-boundary.md). The app handles customer names, phones and addresses, and puts secrets in URL paths (password reset, staff invitation, customer links, the Messenger batch API). The SDK's request-context helper attaches the full URL, query string, client IP and user agent to every event and exception, so left alone it would send those secrets to PostHog.

## Decision drivers

- No customer data, secret or login email leaves the app.
- Analytics must never break or slow a request, and must be off when not configured (tests, local runs without a token).
- One repository, one Render service ([ADR 0010](0010-deployment-and-trust-boundary.md)); no new service to run.
- A future secret-bearing route must not leak by accident.

## Decision

- **Events and errors come from the server.** `src/posthog.js` builds one client from `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST`. With either missing the client is `null` and every call site uses `posthog?.`, so nothing is sent and nothing fails.
- **Identity is the numeric user id.** `distinctId` is `String(user.id)`, set from the session on every request after the session middleware, and by the login and registration handlers. A customer who reaches the app only through a link has no user id and is not identified.
- **Person properties are an allowlist** (`src/utils/posthogIdentity.js`): `role` and `company_id`. The email, name, phone and address are never sent.
- **Events are named for what happened, with counts and ids only:** `account_registered`, `user_logged_in`, `service_request_created` / `_updated` / `_cancelled` / `_confirmed`, `review_saved` / `_removed`, `spreadsheet_import_completed`, `scheduling_link_batch_created`, `messenger_batch_staged` / `_restaged`, `rebooking_links_created`, `route_plan_built`. Events that depend on a database change fire only when the model reports the change happened. No event carries a name, phone, address, note or review text.
- **Everything is scrubbed before it is sent** (`beforeSend` in `public/js/posthogScrub.js`): the query string and fragment are removed from `$current_url`, `$request_path` and `$pathname`; the token segment of `/reset-password/:token`, `/staff-invite/:token`, `/l/:token` and `/api/messenger/batches/:token` is replaced with `:token`; and `$ip` is deleted. The match ignores letter case, because Express does when it routes a request. The browser uses the same file. A test reads `src/routes` and fails when a `:token` route is not covered.
- **Unhandled exceptions** are captured with the middleware `setupExpressErrorHandler` registers, placed before the app's own error handler, and `enableExceptionAutocapture`. The Messenger API router answers its own errors, so it runs the same middleware itself before it answers a 500 (Mason, 2026-12-05). Its 400, 413 and 429 answers are not sent. It answers an unsupported charset or encoding (415) as a 500, so that is sent, unlike a web page's 415. The caller has no session, so the app attaches no user id.
- **Expected client errors are not sent** (Mason, 2026-12-05). An error with status 400, 403, 404, 412, 415, 416 or 429 never reaches the capture: `src/app.js` takes the helper's middleware and skips it when `isExpectedClientError` (`src/middleware/errorHandler.js`) is true. That covers unknown pages, a missing or wrong CSRF token, a refused role or honeypot field, the rate limit, and a request the server cannot read: a badly encoded path or body, a failed precondition or range on a static file, and an unsupported charset or encoding. **413 is the exception and is still sent**, although it has its own page: the app's size and field limits cause it, so it shows when a real form has outgrown them. It also writes one warning to the server log (method and limit only), which does not depend on PostHog being set up (Mason, 2026-12-05). The skip list is separate from the list of error pages, so a new page is still tracked until its status is added. Everything the app answers with its 500 page is sent. A page that answers with its own status without raising an error, such as a form shown again with 400, was never sent. This rule is for the web pages; the Messenger API's is above.
- **A database outage seen by the health check is sent once** (Mason, 2026-12-07). `/health` answers its own 503 without raising an error, and it runs before the session and the request context, so the controller calls `captureException` itself: on the first failed check, and again only after a successful one. The exception is a fixed message with the database error code, because a connection error can name the host and port; the full message stays in the server log (2026-12-10).
- **Shutdown flushes the queue.** On SIGINT or SIGTERM the server stops accepting connections, waits up to three seconds for PostHog to send what is queued, then exits 0. A shutdown that does not finish in three seconds exits 1. The same stop closes the database pool alongside the flush (2026-12-07, `src/utils/shutdown.js`).

## Session replay

- **On with analytics.** The same two variables turn it on, with no separate switch (Mason, 2026-12-04). Setting them in production records production, and `pnpm dev` and `pnpm dev:test` record local use into the same project.
- **Served from this server.** `/vendor/posthog.js` is the SDK's single self-contained build, with `disable_external_dependency_loading`, so `script-src` is unchanged. The Content-Security-Policy gains `connect-src` for the ingestion and assets hosts and `worker-src 'self' blob:`, only when configured.
- **A page is private until listed.** `src/middleware/replayPages.js` lists the views that load the SDK: public pages, public reviews, signed-in customer pages, account pages and staff pages. Never listed: password reset, staff invitation and customer link pages (secret in the URL), the link batch result (live links and a CSV inside a `data:` URL), the staged Messenger batch (the token as a link and a QR code), and the customer page while it shows a new link. Forgot password and error pages are not listed either.
- **Masked in the browser** (`public/js/replay.js`): all text, all typed input, and every attribute except those that shape the layout. A recording shows the layout, clicks, scrolling and which page, not what the page said.
- **Replay only.** Autocapture, pageviews, heatmaps, dead clicks, console and network capture, exception capture, surveys and feature flags are off in code, whatever the project settings say.
- **Identity.** A signed-in visit is identified by the numeric user id with no properties, and forgotten after sign-out. Recording starts only once the identity is set, and every change of identity begins a new session, so each recording has one owner. The browser keeps its state in `sessionStorage`, not a cookie. Anonymous ids are not merged into the person.
- **Client IP.** Browsers send to PostHog directly, so the server's removal of `$ip` does not cover them. The project setting **Discard client IP data** must be on before this is used in production.

## Alternatives considered

- **PostHog's pasted snippet** (on 2026-12-01 any browser SDK was rejected). Still rejected: it loads code from PostHog's hosts, so `script-src` would have to allow them.
- **Record every page and rely on masking.** Rejected: a link, a CSV or a QR code can carry a secret in a form masking was not built for.
- **A separate replay switch, off by default.** Mason chose not to have one.
- **Skipping every 4xx.** Rejected: 413 may mean a limit is too low, and a 4xx the app has no page for, such as one passed on from an outside service, is a server fault.
- **Skipping every status that has an error page.** Rejected: it would drop 413 as well.
- **Dropping client errors in `beforeSend`** by response status. Rejected: the helper waits at most a second for the status, so the filter would depend on timing.
- **Logs through OpenTelemetry.** Built in the first setup and removed: it added three dependencies to send two start and stop messages.
- **Sending the email as a person property** to find a user in PostHog. Rejected: it is personal data and the numeric id already identifies the person to the people who can look it up in the database.
- **Dropping the request-context helper.** Rejected: the error handler builds the same URL from the request, so exceptions would leak anyway, and error tracking is the point.
- **Passing the client into `createApp` to test every `capture` call.** Deferred: it touches nine controllers for little confidence. The scrubber and the identity allowlist, where a mistake leaks data, are tested directly.

## Consequences

- PostHog (a third party) receives events with the user id, role and company id, request methods and masked paths, user agents and exception traces. The host (`us.i.posthog.com` or the EU one) decides where it is stored.
- A fault that shows up only as a skipped status, such as a form that sends no CSRF token or a limit set too low, no longer appears in error tracking.
- An exception message or stack that itself contains a secret or personal value is not scrubbed. One was found on 2026-12-05: for a badly encoded path the message repeats the path segment, so a mangled token link would send its token (shown on this machine; PostHog was not searched for a real case). Skipping 400 stops that one, and the error handler no longer logs it. No other such message is known; new errors that interpolate user input should be reviewed.
- An exception is personless on the first request of a visitor with no session, and on the Messenger API, whose router runs before the session.
- PostHog also receives recordings of listed pages: layout, pointer movement, clicks, scrolling, page paths (which contain record ids), browser and screen details, and the numeric user id. The value of a ticked checkbox or radio button is not masked; today these are record ids and fixed words, and a test keeps it so.
- The browser SDK is about 860 KB before compression, loaded on listed pages.
- The attribute and masking behaviour belongs to the pinned `posthog-js` version, so raising it means re-running the replay check.
- `posthog-node` and `posthog-js` join the production dependencies ([dependency management](../security/dependency-management.md)).
- Production needs `POSTHOG_PROJECT_TOKEN` and `POSTHOG_HOST` set on Render. The token is a public project key, not a secret, but is kept in the environment like the rest.
- `pnpm test` blanks both variables so the test suite never sends events, even when `.env` holds real values; `tests/posthog.test.js` fails if the client exists during a test run. `pnpm dev` and `pnpm dev:test` still send events to the same project, so local use shows up there.
- Open: whether a customer who signed in by link should get an identity, a retention period for events and recordings in PostHog, and whether customers and visitors must be told they are recorded. All are `TODO (Mason)`.

## References

- `node_modules/posthog-node/dist/extensions/express.mjs` was read: it shows the request-context helper sets `$current_url`, `$request_method`, `$request_path`, `$user_agent` and `$ip`, and that the error handler builds the same data. It was read again on 2026-12-05: `setupExpressErrorHandler` has no option to skip errors. `tests/middleware/errorTracking.test.js` checks what is and is not sent against a stand-in for PostHog on the same machine.
- PostHog's own documentation pages were not opened when this ADR was written; the SDK's type definitions in `node_modules/posthog-node/dist/types.d.ts` were the source for `beforeSend`.
- Session replay was checked on 2026-12-04 by running the app on test data against a stand-in for PostHog on the same machine and searching everything the browser sent. One run on fictional data against PostHog itself showed the SDK loading under the policy, a recording being stored and no IP address on events; the recording's contents were not inspected there, and that run came before recording was moved to start after the identity is set.
- `tests/messengerApiErrorTracking.test.js` checks what the Messenger API sends, and that its batch token is masked, against a stand-in for PostHog on the same machine.
- [ADR 0010](0010-deployment-and-trust-boundary.md), [environment variables](../setup/environment-variables.md).
