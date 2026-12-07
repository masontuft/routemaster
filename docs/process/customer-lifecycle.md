# Customer Lifecycle: From Import to Route

**Last verified:** 2026-11-16 against the code on `main`.

This is the end-to-end process as the app does it today: how a customer gets onto the list, hears about service, picks a day, is booked, and is driven to. It is a living document. Processes change, so the sections below say where each step lives in the code, and a test keeps the page paths in this file honest.

## Lifecycle flow

The main path follows steps 1–9 below. Visitors can also enter through the public scheduling form, and existing customers can log in directly. Staff means an owner or dispatcher; importing is owner-only. Dashed arrows show the optional tentative-booking path, which requires the owner option and eligible returning customers.

```mermaid
flowchart TD
    import["Owner: import customers, properties and past jobs"]
    areas["Staff: set up areas and service days"]
    outreach["Staff: share personal links manually or through Sprinkler Messenger"]
    openLink["Customer: open personal link and press Continue"]
    login["Customer: log in directly"]
    choose["Customer: choose property, service and preferred day"]
    publicForm["Visitor: submit public scheduling form"]
    matched{"Name, phone and street match an existing customer?"}
    needsReview["Needs Review: request linked to a lead"]
    resolve["Staff: match to an existing customer or create one"]
    requested["Requested: waiting for staff to book a day"]
    scheduled["Scheduled: staff have booked the day"]
    route["Staff: locate properties and build the daily route"]
    completed["Staff: perform service and mark Completed"]
    review["Customer: optionally leave a review"]
    rebook["Next season: staff choose an area and year"]
    cancelled["Cancelled: this request ends"]
    tentative["Staff: pencil in an eligible customer as Scheduled, tentative"]

    import --> areas --> outreach --> openLink --> choose --> requested
    login --> choose
    publicForm --> matched
    matched -->|Yes| requested
    matched -->|No| needsReview --> resolve --> requested
    requested -->|Staff book a day| scheduled
    scheduled --> route --> completed
    completed --> review --> rebook
    completed --> rebook
    rebook -->|Service days set for chosen year| outreach
    rebook -->|Set up missing service days| areas

    needsReview -->|Staff cancel| cancelled
    requested -->|Customer or staff cancel| cancelled
    scheduled -->|Staff cancel| cancelled
    scheduled -->|Staff reschedule| scheduled

    areas -.->|Owner option enabled| tentative
    tentative -.->|Customer confirms or staff record confirmation| scheduled
    tentative -.->|Customer chooses another day| requested
    tentative -.->|Customer declines| cancelled
    tentative -.->|Include while owner option is on| route
```

Completed and Cancelled are final for a request, not for the customer record. Rebooking starts a new request cycle. A tentative booking is already Scheduled and can be routed while the owner option is on; confirmation is not a prerequisite for that route. The normal linked-customer form limits day choices when the property's area has upcoming service days. A date submitted through the public form remains a preference until staff book it.

## How to keep this current

- **Change the process, change this file in the same pull request.** Any work that adds, removes or renames a page in the steps below, or changes who may do a step, a rule, or a status, updates this file.
- **A test enforces the paths.** `tests/processDoc.test.js` fails if a page path written in backticks here is not a real route, and if a route under the process areas listed in that test is missing from this file. When it fails, fix the doc, or fix the route if the doc was right.
- **Write what is true, not what is planned.** Planned work goes in the [roadmap](../product/roadmap.md). Anything not built is marked as a gap.
- **Update the date above** only after re-reading the steps against the code, not when only a typo is fixed.
- **Record the change** in the list at the bottom.

## Moving between staff tasks

The existing staff screens and owner import screens share a **Staff Workflow** navigation row: Customers, Areas & Days, Rebooking, Send Links, Messenger, Requests, Day Board and Routes. Owners also see Import. The current section is marked, and the links wrap on phones. Customer and public pages do not show this navigation.

An area's page links straight to Messenger, manual scheduling links and rebooking with that area selected. Each area day opens the day board or route builder for that date. The link-preview and Messenger-preview pages link back to that area's days. The day board and route builder link to each other with their displayed date, including after a booking submission. Request details use the scheduled date when present, otherwise the preferred date, to open the day board; scheduled requests also link to that day's route.

Import results link to area setup, customer review and rebooking. Link results and Messenger batch screens provide next-step links to requests, booking and further outreach where appropriate. Navigation links only open existing pages: they do not save edits, create batches, send messages or book jobs. Save forms, copy one-time links or download their CSV before leaving the page.

Rebooking's day-setup links keep the chosen area (or All areas) and year through the existing area screens, their saves and validation errors. The area screens show a Continue Rebooking button once upcoming days exist in that year. Rebooking link results retain that same return context and point to Stage for Messenger.

## The people

| Role | Does |
| --- | --- |
| 2026-11-19 | An owner can read an audit log of their company at `/admin/audit`: who changed a login email (their own or someone else's), a password, a role, or created a staff user, with the old and new email or role. Passwords are never shown. Each entry is written in the same transaction as the change. Nothing else is logged yet. No step of the process changed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Login emails can be changed. Any user with a password changes their own at `/account/email` (current password, then the new email twice). An owner changes the email of a user of their own company on `/admin/users`, without that user's password, and cannot change their own there, a link-only customer's, or one to an address that is already a login. The user keeps their password. No step of the process changed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Any user who has a password can change it at `/account/password`, from the account menu: current password, then the new one twice. It ends the user's other sessions. A customer who signs in by link has no password and no page. No step of the process changed, and the "Last verified" date is unchanged. |
| 2026-11-19 | A company's customers have their own pages: a company home page, services, reviews, contact, register, login and the schedule steps, at an address under /w/ and the company's slug. A request made there is that company's, a schedule flow cannot cross companies, and after logging in or registering a user lands on their own company's home page. The bare pages are unchanged and belong to the first company. No staff page changed, and the "Last verified" date is unchanged. |
| 2026-11-19 | A company can be made: `pnpm company:create` makes a company, its owner login and its services in one step, run by Mason with the owner's password in `OWNER_PASSWORD`. The owner then logs in at `/login` and works in their own company, with an empty customer list. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Rules: two companies can now hold the same area name, route day, setting, import mapping and lead, and an insert with no company is refused instead of going to company 1 (migration 033 of ADR 0018). Nothing a user does changes. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Who may do a step: the spreadsheet import and its saved mappings, the import batch pages and the clear pages that list batches, link batches and the rebooking links, staging and reading Messenger batches, and the contact messages inbox are limited to the logged-in user's company (pass 2d of ADR 0018). The import writes its customers, properties, areas and jobs into the owner's company and refuses a service type of another. A Messenger batch holds only its company's customers. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Who may do a step: the areas page and an area's days and city, the route builder, the scheduling settings, the rebooking page, the day board and penciling in, and the area chosen on a property's edit page are limited to the logged-in user's company (pass 2c of ADR 0018). A property cannot be put in another company's area. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| Owner | Everything a dispatcher does, plus import, clearing customers, users and the service catalog |
| Dispatcher | Areas and days, links, matching, the day board, routes |
| Customer | Opens a link or logs in, requests service, picks a day, cancels, reviews |

Every user belongs to one company ([ADR 0018](../adr/0018-companies-and-company-scoped-data.md)), and the session carries it. Only one company exists today, Tuft Sprinkler Blowouts, and a second cannot be created safely yet. Each company has its own service catalog, requests, leads, reviews, areas and their days, routes, settings, rebooking lists, imports, link batches, Messenger batches and contact messages, and staff see and change only their own company's. The users page lists and changes only the owner's own company's users, and "the last owner" means the last owner of that company. A staff user an owner creates joins the owner's company. A customer who opens a link joins the company of the customer the link belongs to. The public pages `/register` and `/schedule` have no company in their address yet, so they use the first company, and so do the public `/reviews`, `/services` and `/contact` pages.

An account with a password can recover access from `/forgot-password`. The form always gives the same response, whether or not the email matches an account. When it does match and email is configured, the app sends a reset link to that login email. The link expires after 30 minutes and can be used once; opening it does not consume it, but setting a new password invalidates it and ends all sessions for the account. A customer who signs in only by link has no password to reset.

An owner can add a staff account directly with a temporary password at `/admin/users/new`, or invite them by email at `/admin/users/invite`. An invitation creates a pending owner or dispatcher account with no password, then sends a seven-day link to `/staff-invite/:token` to set one. The owner can resend the invitation from `/admin/users` while the account is pending. Setting a password consumes every invitation link for that account.

## Owner options

The owner sets company-wide options at `/admin/settings` (saved by posting there). There is one so far: **Allow booking customers who have not confirmed**, off by default. Off means the day board and the route builder deal only with jobs the customer asked for. On means staff may pencil in a customer who has not picked a day, as a tentative booking (step 6). The option is stored in `app_settings` and read on every request, so a change takes effect at once. Turning it off stops new pencil-ins but leaves existing tentative bookings alone.

## The status of a request

`Needs Review`, `Requested`, `Scheduled`, `Completed`, `Cancelled`. The moves staff can make are in `src/utils/transitions.js`: Needs Review goes to Requested (by matching) or Cancelled, Requested goes to Scheduled or Cancelled, Scheduled can be rescheduled or go to Completed or Cancelled, and Completed and Cancelled are final.

## 1. Import customers

- **Who:** owner.
- **Where:** `/admin/import`, then `/admin/import/mapping`, `/admin/import/preview` and `/admin/import/confirm`. The result of a run is at `/admin/import/batches/:id`.
- **What happens:** the owner pastes a public Google Sheet link, picks a tab, maps the columns and sees a read-only preview. Confirming writes customers, properties and past jobs in one transaction. Running it twice changes nothing.
- **Rules:** a row with no city keeps its street and is flagged. Customers are matched on normalized name, phone and street. A name is cleaned and checked first ([ADR 0016](../adr/0016-person-name-rules.md)): "Sam & Ruth Example" and "Sam and Ruth Example" are the same customer, and a rental note such as "(rental)" is taken out of the stored name. A row whose name needs a person (a note about a relative or the property, a placeholder such as "resident" or "vacant", a business or an association, a number, a character that is not normally in a name, last name first) is skipped and listed under Cannot Import with its reason. The owner fixes the cell in the sheet and runs the import again, which is safe to repeat. A name of one word only still imports, with a warning. The import creates areas from the sheet's area column but never adds days.
- **Undo:** the owner can clear customers by import batch (`/admin/clear/batches/:id`) or all at once (`/admin/clear/all`), starting from `/admin/clear`. Each shows what would go first.
- **Code:** `src/import/`, `src/controllers/import.js`.
- **Gaps:** no `.xlsx` upload. A rental note taken out of a name is not recorded anywhere yet. One status applies to every row of a tab, so cancelled rows are not told apart from completed ones. A free-text area column ("Sub") creates one area per spelling, so a large sheet can produce close to a hundred areas to tidy. A tab with no city column imports properties with no city (see the area city in step 2).

## 2. Set up areas and their days

- **Who:** owner, dispatcher.
- **Where:** `/staff/areas` and `/staff/areas/:id`. Days are added at `/staff/areas/:id/days` and removed at `/staff/areas/:id/days/delete`. A property is put in an area on `/staff/properties/:id/edit`, where an area can also be made on the spot: choosing "No area/Other" shows a New Area field, and a name typed there makes the area and puts the property in it. An area can also have a city, set for many areas at once with `/staff/areas/cities` from the areas list.
- **What happens:** the Areas page shows a collapsible month calendar (collapsed initially) above the area table, with all assigned areas stacked on each date. Area Calendar, Area Details, and Add an Area start collapsed on an ordinary visit and open independently. Calendar additions, removals, validation errors, and month navigation retain an open calendar; successful edits and month links return to its heading. Phones show an agenda of assigned dates. Staff add assignments from the calendar form and remove them beside each area through `/staff/areas/calendar/days`; dates open the Day Board and area names open Manage Days. Navigation and edits retain the displayed month and rebooking context. Past assignments are visible but cannot be edited from the calendar. Calendar edits use the existing today-through-366-days limit and, during rebooking setup, the selected year. Removing an assignment does not cancel existing requests or routes. Staff also list the dates they will work each area on its detail page. A date is stored on its own, so one week can be skipped without a rule.
- **Rules:** a customer whose property has an area with upcoming days can only request one of those days. A property with no area, or an area with no upcoming days, can still request, and the date is a preference.
- **The area city:** imported sheets often give a street and an area but no city. A property with no city of its own is looked up on the map, and shown on the route, with its area's city. A property's own city always wins. Changing an area's city sends its city-less properties back to be looked up again.
- **Code:** `src/models/area.js`, `src/controllers/areas.js`.

## 3. Make the links

- **Who:** owner, dispatcher.
- **Where:** for a whole area, `/staff/link-batches/new` then `/staff/link-batches`. For one customer, `/staff/customers/:id/links`, revoked at `/staff/customers/:id/links/:linkId/revoke`.
- **What happens:** one link per customer, shown once on the result page and as a CSV. Only a hash is stored. By default a customer who already has a working link is skipped, and customers with no usable phone are listed, not linked. A batch holds at most 500 links and lasts 1 to 120 days (30 by default). Each run is recorded in `link_batches`.
- **The generic link:** `/schedule` is one public page for anyone, and every other company has its own at an address of the form /w/ then its slug then /schedule, with the same steps (written without code formatting because the slug varies). Name, phone and street that all match a customer create a Requested request. No match creates a Needs Review request that points at a lead, a record of who typed those details (see step 6). The same person asking again reuses their lead. The visitor sees the same page either way.
- **Code:** `src/models/linkBatch.js`, `src/models/accessLink.js`, `src/models/lead.js`.

## 4. Send the links

- **Who:** owner, dispatcher.
- **By hand:** staff copy the list from step 3 into their own texting tool. The app sends nothing.
- **Through Sprinkler Messenger:** `/staff/messenger-batches/new` previews an area, and its POST to `/staff/messenger-batches` stages a batch of the customers who could be texted. The result page shows a deep link once. Opening it in Messenger fetches the batch from the Messenger API (see ADR 0015), which makes each customer's link at that moment. `/staff/messenger-batches` lists past batches and `/staff/messenger-batches/:id` shows who was texted, from what Messenger reports back. A batch holds at most 500 customers, can be opened for 1 hour and reported on for 24. A batch can also be started from the results page of a link batch (step 3, or step 9), with the **Stage for Messenger** button under each area, which posts to `/staff/messenger-batches/from-link-batch`. It stages the customers that link batch made links for whose link is still live (not revoked or expired), for its lifetime in days. The links already on the page stay good; Messenger makes its own when it fetches the batch, so those customers have two working links. A batch that is stranded, because its link was lost or Messenger did not open it within the hour, can be staged again: the **Stage Again** button on `/staff/messenger-batches/:id`, which posts to `/staff/messenger-batches/:id/stage-again`, makes a new batch with a new link for everyone not marked sent (failed, skipped and not yet reported), with the same message and link days, and closes the old batch's link. If any customer is still "not yet reported", the page warns that Messenger may have texted them without its report arriving, and the dispatcher must tick a box to confirm they were not texted before the server will stage again. A batch can be staged again only once, so a double click, a refresh of the page that posted, or a second tab cannot make two batches: the second request is refused with the number of the batch the first made, and the batch pages link to each other. If that batch's link was lost too, stage again from that batch.
- **Gaps:** "sent" means the phone's messaging app took the message, not that the customer got it, and iOS needs a tap per customer, so a large batch takes a while. Messenger shows only `{name}` and `{link}` in the message (more placeholders are on the [roadmap](../product/roadmap.md)). Hand-copied links have no record of which were texted. Opt-out and consent are not built.
- **Code:** `src/models/messengerBatch.js`, `src/controllers/messengerBatches.js`, `src/controllers/messengerApi.js`.

## 5. The customer picks a day

The generic scheduling forms, including company-specific pages, reject a filled hidden honeypot with 403 before validating or saving the submission. Empty or omitted fields proceed normally; no extra task is presented to the customer.

- **Who:** customer.
- **Where:** `/l/:token` shows a Continue button, and its POST signs the customer in. Opening the link alone logs nobody in, because email scanners open links. Then `/requests/new` creates the request. After that the customer can use `/requests`, `/requests/:id`, `/requests/:id/edit` and `/requests/:id/cancel`, and `/properties/new` (saved by posting to `/properties`) to add a property. A visitor without a link uses `/schedule`, `/schedule/date` and `/schedule/thanks`.
- **What happens:** the customer chooses a property, a service and a day. The request is created as Requested with `preferred_date`. A customer can change the date or cancel only while it is still Requested, or while staff have penciled them in (see step 6).
- **Rules:** the server refuses a day outside the property's area days when the area has them.
- **Code:** `src/controllers/link.js`, `src/controllers/requests.js`.

## 6. Match, then book the day

- **Who:** owner, dispatcher.
- **Matching:** a Needs Review request is matched to an existing customer or made into a new one at `/staff/requests/:id/match` and `/staff/requests/:id/match/new`. Until it is matched it cannot be scheduled.
- **Leads:** the name, phone and street a visitor typed are kept once, on a lead, not on each request. A lead is matched on all three typed together, so one person at two streets is two leads. Matching one request, to an existing property or as a new customer, matches that lead's other Needs Review requests to the same customer and property in the same step and marks the lead as converted. A request cancelled before it was matched stays as it was. The match page says how many others will be matched. Deleting a customer deletes their leads, and the unmatched requests still pointing at those leads, with them; the delete pages count both. A request that was matched to a different customer only loses its link to the lead. A lead of a visitor who never became a customer is not customer data and stays.
- **One at a time:** `/staff/requests` lists requests, `/staff/requests/:id` shows one, and `/staff/requests/:id/status` moves it, with a date when scheduling.
- **Many at once, the day board:** `/staff/day-board` shows the Requested jobs that asked for a day, grouped by area and street, with the jobs already booked for it. `/staff/day-board/schedule` books the ticked ones. Each is a normal status change to Scheduled with `scheduled_date`, and a history entry. Only Requested jobs are booked there, at most 200 at a time, and a day in the past is refused.
- **Penciling in (only when the owner option is on):** `/staff/day-board` also lists customers in areas worked that day who were served in an earlier year and have nothing booked in that year. `/staff/day-board/pencil` books the ticked ones as **tentative**: a new Scheduled request for the day, on their property in that area, for the service they last had done. The form carries only the customer ids. A customer is skipped if no property of theirs is in an area that works the day, or if they are not in the not-yet-booked group for that year (never served, declined or already booked), which the server checks again with the customer's row locked, so a forged form cannot pencil in anyone the list would not show. A customer's own request takes the same lock. The day board marks tentative bookings.
- **Confirming a tentative booking:** the customer sees "Please Confirm Your Day" on `/requests/:id` and can confirm it (`/requests/:id/confirm`), choose a different day (`/requests/:id/edit`, which returns the request to Requested for staff to book) or decline it (`/requests/:id/cancel`). Saving the edit page with the same day counts as confirming. Staff can mark it confirmed, for example after a phone call, at `/staff/requests/:id/confirm`. Completing or cancelling a request clears the tentative mark.
- **Code:** `src/models/dayBoard.js`, `src/models/staff.js`, `src/models/serviceRequest.js`.

## 7. Build the route

- **Who:** owner, dispatcher.
- **Where:** `/staff/routes`, with `/staff/routes/locate` and `/staff/routes/build`.
- **What happens:**
  1. Find Locations looks up a map point for each booked address (Google when a key is set, then Nominatim) and saves it on the property. At most 15 per click.
  2. Addresses that were not found are listed with a link to fix them. A job without a point is left off the route.
  3. Build Route takes a start address, a start time and minutes per stop, orders the stops with nearest-neighbor and a 2-opt pass, times them, and saves one route for the day. Building again replaces it.
- **Output:** a table with arrival time, phone and notes for each stop, the total miles and drive time, and Google Maps links split into parts. The page warns if the day's booked jobs changed after the route was built.
- **Tentative stops:** a penciled-in job (step 6) is on the route only while the owner option is on. It is marked tentative in the table, and the summary says how many stops are unconfirmed. With the option off, the page says how many tentative jobs it left off, and a route built earlier that holds tentative stops is flagged out of date and shown without its stops table or map links until it is rebuilt. A route is also out of date when a stop's map point was cleared or found again after it was built, for example when an area's city changed.
- **Rules:** distances are straight-line, so times are estimates.
- **Code:** `src/routing/engine.js`, `src/geocoding/`, `src/models/routePlan.js`.
- **Gaps:** one route and one starting point per day. No print or export. Technicians cannot see routes.

## 8. The day, and afterward

Review submissions reject a filled hidden honeypot with 403 before validating or saving the review. The existing customer ownership and Completed-request rules still apply.

- **Who:** staff, then the customer.
- **What happens:** staff drive the route and move each request to Completed on `/staff/requests/:id/status`. A customer with a Completed request can write a review at `/requests/:id/review`, and can delete their own review at `/requests/:id/review/delete`. Staff moderate reviews at `/staff/reviews`.
- **Gaps:** the app has no technician login, so completion is marked by staff.

## 9. Rebooking next season

- **Who:** owner, dispatcher.
- **Where:** `/staff/rebooking`, with `/staff/rebooking/links` to make the links.
- **What happens:** pick an area, or **All areas** for every customer with a property, and the year you are booking for. First, set up upcoming service days in that year using the existing area pages. Next-step links preserve the area/year and return to rebooking. The setup forms respect the existing 366-day date-entry limit and explain when a chosen year is outside it. Then choose customers and prepare links for Messenger. Customers are sorted into four groups: **not yet booked** (served in an earlier year, nothing this year, the outreach list and ticked by default when its service days are ready), **declined** (cancelled this year), **never served** (no completed job before), and **already booked**. Each row shows the last service date, whether a link was made this year, and whether a working link exists. Customers whose area needs days cannot be ticked yet; Select All also skips them. Staff tick customers and make links for just those, then use Stage for Messenger on the results page. Select All and Clear need scripts; without them, customers are ticked individually. A count shows how many are ticked. Links appear once, as in step 3, and the customer then picks a day as in step 5. The year checks service-day setup and selects the outreach list; it does not bind the link to a season. The customer date picker still shows the property's upcoming area days across years.
- **Rules:** a year is the year of the day a request was booked for, or asked for if never booked. A job completed this year counts as booked, which suits a service done once a year. An id that is not in the chosen area is ignored. Customers who already have a working link are skipped unless asked for. One batch holds at most 500 links, which limits a single area. For **All areas** the app makes one batch per area, so there is no limit on how many you tick: each customer belongs to the area of their first property (the lowest id), so a customer with properties in two areas is linked once, and a customer whose first property has no area needs an area assignment before rebooking links can be made. Each batch is its own transaction and records its area. If one area fails (a database error, or more than 500 customers of its own), the others still go ahead, and the page lists the areas that failed with what to do. A database error can be retried, because customers who already have a working link are skipped. An area with more than 500 ticked customers needs fewer ticked in one run. A run where nobody needs a link records no batches. The result page shows a section for each area, with its own CSV.
- **Service-day prerequisite:** before making any links, the server rechecks upcoming days in the chosen year for areas of the selected recipients who would receive new links. For All areas this uses the existing first-property owning-area rule. A missing day setup blocks the whole request before any batch or link is made; unrelated, unticked areas do not block it. A recipient whose owning property has no area must be assigned to one with service days first. Past days and days in another year do not satisfy the prerequisite. Later batch-size/database failures remain independent per area as described above.
- **Concurrent calendar edits:** rebooking checks the prerequisite again inside each area's link-creation transaction while holding that area's row lock. Removing a service day acquires the same company-scoped lock. If removal commits first, that area's batch is refused with a setup message; if creation locks first, removal waits for its commit. All areas still commits independent batches, so a late calendar change can refuse one area while other ready areas succeed. Locks are held one area at a time, avoiding cross-area lock-order cycles. Dates remain editable after links have committed; links do not freeze the calendar.
- **Code:** `src/models/rebooking.js`, `src/controllers/rebooking.js`, `src/controllers/areas.js`, `src/utils/rebookingContext.js`.
- **Gaps:** the first property decides a multi-property customer's area, which stands in for "the residence" until properties have a type (on the [roadmap](../product/roadmap.md)). The app does not record that a customer replied by phone, only that a link was made. A company that serves more than once a year, or whose season spans New Year, is on the [roadmap](../product/roadmap.md).

## Known gaps in the whole process

- Sending links is manual and unrecorded.
- Every table that holds one company's data is kept apart by company, and the database no longer has a default company or a global key that stops two companies holding the same area name, route day, setting, lead or import mapping (migration 033, ADR 0018). Mason makes a second company with its owner and services by running `pnpm company:create`, and its customers reach it at its own address under /w/ and the company's slug (home, services, reviews, contact, schedule, register and login). The bare public pages belong to the first company. A company's name is the only thing about its appearance that is its own: logo, colors and copy are not built.
- A Completed or Cancelled request cannot be reopened. Rebooking makes a new request through the customer's own choice of day (step 9). Booking a customer who has not confirmed is built, behind the owner option, in step 6.
- There is no per-day capacity limit, so a day can be over-booked.
- The route builder has been tested with fake map responses and not yet with real addresses.
- The app records that a link was made, not that a customer replied or was called. Tentative bookings send no message, and a customer who only ever used a link may have an expired link.
- A season is a calendar year, and a job completed this year counts as booked, which suits a service done once a year. A twice-a-year service or a season that spans New Year is on the [roadmap](../product/roadmap.md).

## Changes to the process

| Date | Change |
| --- | --- |
| 2026-12-05 | Added an editable month calendar above the Areas table, an agenda on phones, and company-scoped calendar assignment edits for owners and dispatchers. Calendar links open the Day Board and Manage Days. Existing scheduling rules and rebooking context are retained; the full-document verification date is unchanged. |
| 2026-12-04 | Rebooking requires upcoming service days in the chosen year before making links, guides staff through existing area pages, and preserves area/year on the return to rebooking and link results. All-area checks cover the selected recipients' owning areas. No new pages, routes, roles or database schema; the full-document verification date is unchanged. |
| 2026-12-03 | Added shared staff workflow navigation and contextual next-step links to existing import, area/day, batching, request, booking and route screens. Area/date context is carried where available. No page, route, role or process rule changed; the full-document verification date is unchanged. |
| 2026-12-03 | Added an embedded Mermaid overview of the existing customer lifecycle, public-form matching, request statuses, tentative bookings and next-season rebooking. No page, role or process rule changed; the full-document verification date is unchanged. |
| 2026-12-03 | Generic scheduling (both steps), reviews and contact reject a filled hidden honeypot before submission validation or writes. Company-specific contact and scheduling use the same rule. No page or role changed; the other steps were not re-verified. |
| 2026-11-23 | A Messenger batch can be staged again only once (migration 035 adds `restaged_from`): a second try, from a double click, a refresh or another tab, is refused and points at the batch the first made, and the two batch pages link to each other. Other steps were not re-read, so the "Last verified" date is unchanged. |
| 2026-11-23 | Staff can stage a Messenger batch again from `/staff/messenger-batches/:id` (a new batch for everyone not marked sent, with a new link; the old batch's link stops opening). A required checkbox guards against texting customers Messenger never reported on twice. Other steps were not re-read, so the "Last verified" date is unchanged. |
| 2026-11-23 | A property's edit page at `/staff/properties/:id/edit` can make a new area: its area list now starts with "No area/Other", and choosing that shows a New Area field. A name typed there (up to 80 characters, not already an area of the company, in any case) makes the area in the user's company and puts the property in it, replacing the list choice. The same two roles may do it as may already pick an area, an owner or a dispatcher. A name that is taken or invalid is refused with nothing changed, and nothing is made when the rest of the form is invalid. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| 2026-11-21 | Owners can invite staff at `/admin/users/invite`; the app emails a seven-day link to set a password, and pending invitations can be resent from `/admin/users`. Direct staff creation with a temporary password remains available at `/admin/users/new`. Other process steps were not re-read, so the "Last verified" date is unchanged. |
| 2026-11-20 | Accounts with passwords can request a reset at `/forgot-password` and set a new one at `/reset-password/:token`. The response does not reveal whether the email matches an account. Reset links expire after 30 minutes, are invalidated by a password change, and opening a link does not consume it. The steps above were not re-read, so the "Last verified" date is unchanged. |
| 2026-11-19 | Who may do a step: the request queue, request pages, status changes, matching to a property or as a new customer, penciled-in confirmation, booking from the day board, review moderation and the service catalog are limited to the logged-in user's company (pass 2b of ADR 0018). Each company has its own service types, so an owner edits only their own. Matching refuses a property of another company. No page was added, removed or renamed, and the "Last verified" date is unchanged. |
| 2026-11-19 | Who may do a step: staff, customers and the customer search, edit, delete, link, bulk-delete and users pages are limited to the logged-in user's company (pass 2a of ADR 0018). A user belongs to one company, a link login joins the customer's company, and `/register` and `/schedule` use the first company. No page was added, removed or renamed, and the "Last verified" date is unchanged, because the steps were not re-read against the code. |
| 2026-11-18 | Step 4, Messenger: the Messenger app now opens the deep link, texts each customer their own message and reports results (Mason shipped it and tested it in production). The Gaps line no longer says it cannot. The "Last verified" date is unchanged, because only this step was re-read: the routes and pages named in it match the code. |
| 2026-11-17 | Deleting a customer, one or in bulk, also deletes the leads made into that customer and their unmatched requests (migration 027). The delete pages list the lead count. |
| 2026-11-17 | Steps 3 and 6: a visitor with no match becomes a lead (`leads`, migrations 025 and 026), and the typed name, phone and street live there instead of on each request. Matching one request matches the same lead's other Needs Review requests too. The date above is unchanged, because only these two steps were re-read. |
| 2026-11-16 | Re-read every step against the code and updated the date above. The routes, roles, limits (500 links and customers, 1 to 120 days, 200 jobs a day, 15 lookups a click, 1 hour and 24 hours for a Messenger batch), status moves and rebooking groups all matched. No step changed. |
| 2026-11-16 | Step 1: import names follow the person-name rules. A joint name matches however it is spelled, a rental note is taken out of the name, a name that needs a person is skipped with a reason until the sheet is fixed, and a one-word name imports with a warning. Customers are matched under the new key, so `pnpm names:renormalize` must be run after deploying. |
| 2026-11-10 | Step 4: a Stage for Messenger button on the link results page stages a Messenger batch for that link batch's customers whose link is still live. |
| 2026-11-04 | Step 4 can stage a batch for Sprinkler Messenger: a staff page to stage it, a list of batches and who was texted, and two token-authenticated API routes the Messenger app will call. |
| 2026-11-04 | Review fixes: penciling in rechecks eligibility on the server and shares the customer lock with the customer's own request; a route with tentative stops is unusable while the option is off; a route goes out of date when a stop's map point changes. |
| 2026-11-04 | All areas makes one batch per area (by each customer's first property) instead of one batch, so a large selection is no longer refused. The result page has a section and CSV for each area. |
| 2026-11-03 | Rebooking: an All areas choice, and Select All and Clear buttons for each group. |
| 2026-11-03 | Route builder includes tentative stops only while the owner option is on, and marks them. |
| 2026-11-03 | Added an optional city on each area, used for map lookups when a property has no city. |
| 2026-11-03 | Added penciling in: tentative bookings from the day board, and customer and staff confirmation (step 6). |
| 2026-11-03 | Added step 9, rebooking: the list of customers to reach again and links for just the ticked ones. |
| 2026-11-03 | Added the owner option for tentative booking (setting and flag only; the booking itself comes next). |
| 2026-11-03 | First version. Covers import through route, as built on `main` after pull request 55. |
