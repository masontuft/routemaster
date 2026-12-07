# Project Summary

Routemaster is Mason's CSE 340 final project (Option A): a web app that takes a sprinkler service business from a customer spreadsheet to a timed route for the day. It pairs with the Sprinkler Messenger phone app for texting.

## The Problem and the Flow

A seasonal service business has to reach last year's customers, collect the days they want, and drive an efficient route. Routemaster covers that loop:

1. Import customers from a Google Sheet, with a preview before anything is saved.
2. Group properties into areas and set the days each area is worked.
3. Make personal links and text them through Sprinkler Messenger.
4. Customers pick a day. No password is needed.
5. Staff book the day and build an ordered, timed route.
6. Next season, rebook the customers who have not booked yet.

The full process is in [customer lifecycle](../process/customer-lifecycle.md), and the screens are in [wireframes](../wireframes/README.md).

## Also Built

Owner, dispatcher and customer roles; password reset and staff invitations by email; reviews and contact messages with moderation; separate data and public pages for each company ([company workspaces](../architecture/company-workspaces.md)); an audit log of account changes; analytics and error tracking with PostHog.

## How It Is Built

| Topic | Summary |
| --- | --- |
| Stack | Node 24, Express, EJS, PostgreSQL, native CSS, no build step ([architecture](../../ARCHITECTURE.md)) |
| Pattern | MVC with thin routes ([ADR 0004](../adr/0004-mvc-app-pattern.md)) |
| Database | 36 numbered SQL migrations ([ERD](../architecture/database-erd.md)) |
| Testing | 835 passing tests on 2026-12-07, with CI on every pull request ([test plan](../qa/test-plan.md)) |
| Security | Sessions, CSRF, role checks, parameterized queries, rate limits ([assessment](../security/security-assessment.md)) |
| Hosting | One Render web service with Supabase PostgreSQL ([deployment](../architecture/deployment.md)) |

## Main Risks and Gaps

- No browser end-to-end tests.
- Route times are estimates from straight-line distance.
- Secret scanning and a dependency audit are not wired into CI.
- `.xlsx` upload, export and payments are not built ([known limitations](../product/known-limitations.md)).
