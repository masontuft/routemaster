# Sprinkler Messenger Integration Spec

Status: Built on both sides. Routemaster has the staff pages and both API routes. The Messenger app has the batch screen (its PR 16, version 1.2.0). Mason reported on 2026-11-18 that it is shipped and tested in production. Decided on 2026-11-04 in [ADR 0015](../adr/0015-messenger-handoff-api.md): the public host is `https://routemaster-8w24.onrender.com`, Routemaster is the source of truth for who was texted, and consent and opt-out handling is a roadmap item. The open questions below that are not marked answered stay open ([issue 37](https://github.com/masontuft/routemaster/issues/37)).

This file describes the integration from both sides. The historical Messenger notes below were checked against its code on 2026-11-04 (read-only). The current built status above comes from Mason's 2026-11-18 production report. On 2026-12-03 Mason kept the batch limit at 500 and texted customer-link expiry at 30 days; dispatcher phone count remains unknown.

## Messenger before the batch screen (historical)

Checked in `/Users/masontuft/GitHub/TSB/SprinklerMessenger` on 2026-11-04. **This list is out of date.** It is what Messenger did before the batch screen was built. Since then Messenger reads the `batch/<token>` link, sends each customer their own message, and reports results back; see `docs/routemaster-batch.md` in the Messenger repo.

- The scheme `sprinklermessenger://` is registered, but no screen reads URL parameters, so a link can only open a screen today. There are no universal links or Android app links.
- Recipients come from a Google Sheet, and its send queue holds `{key, name, phone}` and fills one shared template. It cannot send a different body to each customer yet (answers open question 1: no).
- Every message opens the phone's text composer and the user taps Send, so nothing sends silently (answers open question 2: a tap per message, on iOS).
- "Texted" is recorded in column H of the sheet through an Apps Script endpoint. That stops being the record when this lands.

## Goal

A dispatcher in Routemaster picks a group of customers, and Sprinkler Messenger on the dispatcher's own phone texts each customer their own scheduling link, using the phone's number and the native Messages app. The dispatcher no longer copies and pastes links one at a time.

## Terms

| Term | Meaning |
| --- | --- |
| Routemaster | The server-rendered web app (Node, Express, PostgreSQL, deployed on Render) |
| Messenger | Sprinkler Messenger, the React Native app, which already has a mass-texting feature |
| Batch | A list of customers chosen in Routemaster to receive a text |
| Magic link | A per-customer scheduling URL that identifies one customer (see `docs/adr/0012-customer-access-by-link.md`) |
| Batch token | A random secret in the deep link that lets Messenger fetch one batch |

## Flow

```mermaid
sequenceDiagram
  participant D as Dispatcher (Routemaster web)
  participant R as Routemaster server
  participant M as Messenger app (dispatcher's phone)
  participant C as Customer
  D->>R: Choose customers, write message template, create batch
  R-->>D: Deep link for this batch
  D->>M: Open deep link on the phone (email it, or send it to the device)
  M->>R: GET batch using the batch token over HTTPS
  R-->>M: Per customer: name, phone, message with a fresh magic link
  M->>C: Send each text with the existing mass-text feature
  M->>R: POST send results (sent, failed, skipped)
  R-->>D: Batch page shows who was texted
```

Text version: the dispatcher creates a batch in Routemaster and gets a deep link. Opening that link on the phone launches Messenger. Messenger fetches the batch from Routemaster, sends one text per customer through its mass-text feature, and reports the results back.

## Deep link

The custom scheme is built first, as decided in ADR 0015. Universal links remain later work.

| Form | Example | Notes |
| --- | --- | --- |
| Custom scheme | `sprinklermessenger://batch/<batchToken>` | Simple to build. Tappable from email and Messages. Another app could register the same scheme, so the link must carry nothing that is valuable by itself beyond the batch token |
| Universal link / App Link | `https://<routemaster-host>/m/<batchToken>` | Needs the `apple-app-site-association` and `assetlinks.json` files served from the Routemaster domain. Falls back to a web page if the app is not installed. More setup |

Rules for either form:
- The link holds only the batch token. It never holds phone numbers, names, or magic links.
- If Messenger is not installed, the web fallback page (universal link form) says so.
- Opening the link must not send anything. Messenger shows a confirmation screen with the customer count, the message template and a Send button.

## Routemaster API (built)

Routemaster had no JSON API before this feature. These two endpoints are built (`docs/api/endpoints.md`), used only by Messenger. Staff stage a batch at `/staff/messenger-batches/new`.

### `GET /api/messenger/batches/:batchToken`

Returns the batch and mints one magic link per customer at this moment. Raw magic-link tokens are not stored in the database (only hashes), so they can only be returned when created.

```json
{
  "batchId": 42,
  "expiresAt": "2026-11-05T18:00:00Z",
  "recipients": [
    {
      "recipientId": 1001,
      "customerName": "Ann Lee",
      "phone": "+12085550101",
      "message": "Hi Ann, call (208) 475-3348 or schedule your sprinkler blowout here: https://<host>/l/<magic-token>"
    }
  ]
}
```

Errors: `404` for an unknown, expired or revoked token (the same response for all three), `429` when rate limited.

A second fetch revokes the links the first fetch minted for the same recipients and mints new ones, and it leaves out anyone already marked `sent`. So a dropped connection can be retried and nobody is texted twice (decided in ADR 0015, replacing the earlier `409` idea). Fetching works for 1 hour after the batch is staged, and results can be posted for 24 hours.

### `POST /api/messenger/batches/:batchToken/results`

```json
{
  "results": [
    { "recipientId": 1001, "status": "sent", "at": "2026-11-05T17:12:03Z" },
    { "recipientId": 1002, "status": "failed", "error": "no signal" },
    { "recipientId": 1003, "status": "skipped" }
  ]
}
```

`status` is one of `sent`, `failed`, `skipped`. Routemaster stores these on the batch so the dispatcher can see who was texted and retry the rest. "Sent" means Messenger handed the message to the phone's messaging system. It does not mean the customer received it.

The message template supports `{name}`, `{link}` and `{companyPhone}`. The company phone is configured by the owner under Admin > Settings and is filled in when Messenger fetches the batch. If no phone is configured, `{companyPhone}` becomes `our office` so the message does not contain an empty customer-facing value.

## Messenger app requirements

1. Register the deep link and handle it when the app is closed, in the background, or open.
2. Fetch the batch over HTTPS only. Reject a certificate error.
3. Show a confirmation screen before sending: customer count, the first message as a preview, and a Send button.
4. Feed the recipients into the existing mass-text feature. Verify first whether that feature can accept a per-recipient message body. If it only sends the same text to everyone, it needs that change, because every customer's link is different.
5. Keep phone numbers and links in memory only while the batch is being sent. Do not write them to persistent storage or logs. Clear them when done.
6. Report results back, and retry the result upload if the network drops.
7. Handle: an expired or already-used token, an empty batch, a phone number that is invalid, the app killed mid-batch, and the dispatcher cancelling.
8. Do not require the dispatcher to log in with a password if the batch token is the credential, but see the security section.

## Platform limits to check before committing

These are from general knowledge, not verified against the current Messenger code or current platform documentation.

- **iOS:** an app cannot send SMS silently. The system message composer (`MFMessageComposeViewController`) must be shown and the user taps Send for each message. A batch of hundreds therefore needs a tap per customer, or a different approach. Check how the existing mass-text feature handles this.
- **Android:** sending SMS programmatically needs the `SEND_SMS` permission, and Google Play restricts which apps may request it. Check the Play policy for Messenger's distribution method.
- **Carrier filtering:** bulk texts from one personal number can be throttled or flagged as spam. Pace sends and keep batches modest. The right batch size is unknown.
- **Consent and opt-out:** texting customers has legal requirements that vary by country and state (consent, identification, opt-out). Confirm what the company already has. This document is not legal advice.

## Security

- The batch token is a bearer secret: 32 random bytes, with only a hash stored. Fetching expires after 1 hour and results after 24 hours. Repeat fetches follow ADR 0015: skip recipients marked sent and replace links minted by earlier fetches for the others.
- The batch response contains phone numbers and working magic links, so it is personal data. Serve it only over TLS, never log it, and send `Cache-Control: no-store`.
- A deep link sent by email can be forwarded or read. Its short fetch window limits the damage, but it can be fetched repeatedly within that window. Sending the link to a specific device (for example a messaging channel only the dispatcher uses) is safer than email.
- Rate limit both endpoints per IP.
- A magic link inside a text is a bearer link too. Mason reaffirmed the 30-day default from ADR 0012 on 2026-12-03; no separate shorter default for texted links is planned.
- Routemaster logs which user created the batch (`created_by`) and when each recipient was sent.

## Routemaster work (not in Messenger)

- Migrations: `messenger_batches` (id, created_by, token_hash, message_template, status, expires_at, fetched_at, created_at) and `messenger_batch_recipients` (batch_id, customer_id, status, sent_at). Delete rules decided when written.
- Staff pages: pick customers (by status, by area, or a search), edit the message template, create the batch, show the deep link, show results.
- The two API endpoints above, with tests for expiry, a second fetch, an unknown token and a partial results upload.
- Update `docs/api/endpoints.md` and the security assessment, and add an ADR: this ends Routemaster's "no JSON API" stance for these two routes.
- Prerequisite: the staff customer search and link management from the dashboard segment.

## Acceptance criteria

1. A dispatcher can create a batch of at least 50 customers in Routemaster and get a deep link.
2. Opening the link on a phone with Messenger installed shows a confirmation screen with the correct count, and sends nothing until Send is tapped.
3. Each customer receives a text containing only their own magic link, and that link identifies only them.
4. After sending, the Routemaster batch page lists each recipient as sent, failed or skipped.
5. Opening the same deep link a second time does not send again.
6. An expired token shows a clear error in the app and returns 404 from the API.
7. No phone number or magic link is written to device storage or server logs.

## Decisions and remaining question

1. Historically answered 2026-11-04: no, the old queue sent one shared template. Superseded by the batch screen shipped and production-tested according to Mason on 2026-11-18: each customer receives their own message and link.
2. Answered 2026-11-04: the user taps Send in the text composer for each message.
3. Custom scheme first (needs only a dev build). Universal links on `https://routemaster-8w24.onrender.com/m/<token>` later.
4. Does the dispatcher use one phone, or several? Unknown (Mason, 2026-12-03); retain as an open operational question and make no device-count assumption.
5. Mason chose to keep the existing 500-customer batch limit on 2026-12-03. This is an application limit, not evidence of a carrier-safe sending volume.
6. Answered 2026-11-04 for now: owners text from their own business phones, so opt-out handling is not built. It is on the [roadmap](../product/roadmap.md).
7. Previously open: whether texted magic links should expire sooner. Answered by Mason on 2026-12-03: keep the 30-day default.
