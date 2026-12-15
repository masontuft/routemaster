# AGENTS.md

This file is the single source of rules for every AI agent working in this repo (Codex, Claude, Cursor, and others). Agent-specific files such as `CLAUDE.md` only point here. Do not put rules anywhere else.

## Project

Routemaster is a web app for service companies that builds daily routes and pairs well with Sprinkler Messenger. See `README.md`. Architecture decisions are in `docs/ARCHITECTURE.md` and `docs/adr/`.

## Reading docs

Open only what the current task needs. A link is a pointer, not an instruction to read it. In a directory page (`docs/README.md`, `docs/adr/README.md`, `docs/ARCHITECTURE.md`, `README.md`) pick the entries that match the task and skip the rest. Search a long file for the section you need before reading all of it. A new page that is mainly links starts with the same "AI agents" line those pages carry.

## Skills

Shared skills are in `skills/<name>/SKILL.md`. Read one only when a rule below names it and your task falls under that rule. Do not copy a skill's rules into this file. Do not invent content for a skill's `TODO (Mason):` placeholders.

Two third-party skills from Supabase live in `.agents/skills/`, installed with `npx skills add supabase/agent-skills` and pinned in `skills-lock.json`: `supabase` and `supabase-postgres-best-practices`. Read the matching `SKILL.md` before Supabase or Postgres work. They are not Mason's rules, so this file wins where they differ: migrations stay in `migrations/` and go through a pull request, the Supabase MCP stays read-only (see Shared context), and nothing is run against the live database without Mason's say-so. The `supabase` skill's feedback steps file a public GitHub issue, so ask Mason first. Refresh them with `npx skills update` and review the diff in a pull request.

## Edit workflow

Follow these steps in order, every time:

1. Read the current version of any file before changing it.
2. Create a new branch off the default branch.
3. Commit the changes to that branch.
4. Open a pull request into the default branch.
5. Never commit directly to the default branch.

Before committing, show Mason a short summary of what will change. Mason reviews and merges. The human signs off.

## Autofix

Scout and Autofix follow the `scout-agent` and `multi-agent-workflow` skills. Autofix branches are named `autofix/issue-<number>-<short-description>`. Reviewer mode: automatic. `.github/workflows/claude-review.yml` reviews every pull request on open and on each push, so Autofix fixes review feedback while the pull request is still a draft, for at most 3 rounds.

### Run settings

These are the settings for the local Codex automations `Routemaster Scout` and `Routemaster Autofix`. Their prompts only
point at this file and the skills, so change a setting here, not in the prompt. Mason confirmed these values when the
automations were set up (`ledger/codex_2026-11-30.md`). They settle the skills' `TODO (Mason)` defaults for this repo.
When an automation's schedule changes, update it here in the same change.

Scout (`scout-agent` skill):

- Schedule: Monday at 9:00 AM America/Boise.
- Research window: the last 14 days. Score each finding 1 to 5.
- Files at most 5 proposals per run. Skips the run when 8 or more untriaged proposals are open.
- Reviews `docs/product/roadmap.md` every run, favours `Now` and well-defined `Next` work, and files at most 2
  roadmap proposals inside the cap of 5. Skips roadmap work that is optional, too large for one focused pull request,
  a duplicate, already built, or blocked by a `TODO (Mason)` or another product decision.
- Returns a ledger-formatted run summary instead of writing to the repo.

Autofix (`multi-agent-workflow` and `github-issue-contract` skills):

- Schedule: weekdays at 9:00 AM, 1:00 PM and 5:00 PM America/Boise.
- Handles at most one issue or one review round per run. This replaces the skill's default of up to 2 drafts per run.
- Takes no new issue while 5 or more Autofix drafts are open.
- Includes its ledger entry in each draft pull request.
- Never adds `agent-ready`, marks a pull request ready, or merges.

## Package manager

Use PNPM. Never NPM.

## Coding style

Follow the `coding-style-preferences` skill for indentation, naming, language settings (plain JavaScript with ESM in this repo) and backend structure. It is the single place those rules live. The package manager rule stays in Package manager above.

## Communication

- When you show an update, include a code snippet of what changed and explain why it was done that way.
- After the explanation, ask Mason whether he wants to be quizzed on the concepts covered. Do not start the quiz unasked.

## Typography

- Write headings (H1 to H6) in UI copy in Modified Chicago Case. The rules are in the `typography-modified-chicago-case` skill.

## UI style

Floors, the shared palette, and anti-slop rules are in `ui-design-foundations`. When a style skill is loaded it is authoritative for its rules. Foundations floors still apply. This file records the choice and points at the skills. It does not copy their rules.

- Base style: `ui-style-conservative`.
- Corner choice (Mason, 2026-12-05): Apple-inspired squircles across all page styles; implementation and fallback rules live in `ui-design-foundations`.
- Page and section overrides: marketing pages (home, services and pricing, about, contact) use `ui-style-futuristic`. The custom 404 and error pages use `ui-style-over-the-top`.
- Palette: `enterprise` (settled, Mason, 2026-11-02): deep blue, white, and bubblegum pink. Brand choice (Mason, 2026-10-31): pink accent is the one loud element, system fonts only, no invented stats or testimonials on marketing pages.
- Mobile platform layer: `ui-design-mobile` applies as phone-browser responsiveness for this website. It combines with the style of the page. It does not replace the base style. There is no native app in this repo.

## Testing

- Use Node's built-in test runner (`node:test`) for unit and integration tests, with supertest for HTTP tests. Test files are named `*.test.js` and live in `tests/`, which mirrors `src/` (`src/utils/money.js` is tested by `tests/utils/money.test.js`). The shared database helper is `tests/helpers/db.js` and fixtures are in `tests/fixtures/`. Tests run only against the database named by `TEST_DATABASE_URL`, never against `DATABASE_URL`. See `docs/adr/0011-testing-and-ci.md`.
- During local development, do not run the full test suite before every commit or pull request. Identify tests that cover the changed files and the user or system flows they affect, then run only those tests with `pnpm test -- <test-file> [<test-file> ...]` (for example, `pnpm test -- tests/import/plan.test.js tests/import.test.js`). Follow dependencies across layers: include relevant model, utility, route, integration, and process tests when a change crosses them. If a change has no direct test, run the closest tests covering its behavior and say what remains unverified. The pull request CI run remains responsible for the complete regression suite via `pnpm test`.
- Keep tests easy to run in a CI/CD pipeline: end-to-end tests for critical user flows, linting, and an automated build on every merge.
- Every major code change must come with a matching test file. The agent judges what counts as major.

## Shared context

Agents share context through the channels below. Use the matching skill for details.

- **Ledger** (`ai-ledger-handoff`): After each segment of work, append an entry to your own file, `ledger/<agent>_YYYY-MM-DD.md`, with Changed, Why, Decisions and Open / next. At the start of a session, or after an agent switch or lost context, read every file in `ledger/` from the last 3 days before working. If there are none, widen the window to 7 days, then 14. Keep each entry to about 10 lines: facts the next agent cannot get from the diff or git log, no code and no test output. Delete files older than 14 days in your pull request (git history keeps them), except a file this document cites.
- **Process doc** (`docs/process/customer-lifecycle.md`): The end-to-end customer process, import through route. A change that adds, removes or renames a page in that process, or changes who may do a step or a rule, updates this file in the same pull request and adds a line to its "Changes to the process" table, which keeps the last 10 rows. `tests/processDoc.test.js` fails when its paths drift from the routes.
- **Message channel** (`agent-message-bus`): Not used right now. It may become a future feature, so do not set up or post to a `messages` table unless Mason says to.
- **Schema** (`erd-sync`): Read `docs/schemas/schema.md` for tables, columns and keys instead of querying the database or reading every migration. A change that adds, drops or alters a table, column or foreign key runs `pnpm schema` (it needs `TEST_DATABASE_URL`) and commits both files it writes: `schema.md` for agents and the Mermaid diagram in `docs/architecture/database-erd.md` for Mason. `tests/schemaDocs.test.js` fails if either drifts. There is no other copy of the diagram: the FigJam board is no longer synced (Mason, 2026-12-09). This replaces the `schema-snapshot` skill's placeholders and the `erd-sync` step for hand-made boards.
- **Migrations** (`migrate-both-databases`): Whenever a migration is added or pulled, or production is migrated, also migrate the test database, test database first.
  - Run `pnpm migrate:test` (it needs `TEST_DATABASE_URL` and refuses to run if that is `DATABASE_URL`). Run it again and expect "Nothing to apply to the test database."
  - `pnpm migrate` against `DATABASE_URL` stays a hand run that only Mason asks for. Render runs it at deploy.
  - `pnpm test` does not do this. It migrates throwaway schemas, never the test database's `public` schema that `routemaster-test` serves.
- **Supabase MCP** (`.mcp.json`): A read-only connection to the live Supabase project, for docs, logs, advisors and looking at schema and data. Do not remove `read_only=true` from its URL. Schema changes still go through `migrations/` and a pull request, never through the MCP. Mason authenticates it himself with `claude /mcp`.
- **Server and cloud agents:** They cannot reach Mason's local Postgres. Rely on CI for database tests. Record any database step you could not verify in the ledger so the next local agent picks it up.
