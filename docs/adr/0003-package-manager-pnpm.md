# ADR 0003: Package Manager

## Status

Accepted

## Date

2026-10-30

## Context

`AGENTS.md` states the standing rule "Use PNPM. Never NPM." The master prompt asks for confirmation before anything is installed.

## Decision drivers

- Mason's standing rule.
- Render must be able to build with it.

## Decision

Use pnpm for all installs and scripts.

## Alternatives considered

- npm. Rejected by the standing rule.

## Consequences

- Mason confirmed that pnpm has deployed successfully on Render in earlier projects. That is his experience, not a statement in Render's documentation: Render's Node version page does not mention pnpm.
- The Render build command is `corepack enable && pnpm install --frozen-lockfile` (Mason, 2026-11-02). The start command stays `pnpm start`, which runs `node src/server.js`. There is no application build step. `render.yaml` runs `pnpm migrate` and then `pnpm start`, because Render's pre-deploy command is paid-only. `package.json` already sets `packageManager` to `pnpm@11.24.0`, the version CI installs and the lockfile was written with. A Render article suggests `packageManager` plus Corepack. pnpm's own CI guide says not to use Corepack. That conflict was seen in search results only. Mason chose the Corepack build command. A Render deploy exists and `/health` responds (Mason, 2026-11-02). The dashboard's exact command string was not copied back.
- Amended 2026-12-10 (Mason): the build command is `pnpm install --frozen-lockfile`, replacing the one above. A deploy failed at `corepack enable` with `EROFS: read-only file system, unlink '/usr/bin/pnpm'`. We infer that Render's build image now ships pnpm there; no Render notice was found. `packageManager` stays, and pnpm is expected to switch to that version itself. That has not yet been confirmed in a Render build log.
- Verify the first Render build before relying on it.
- Installed dependencies: `express`, `ejs`, `pg`, `express-session`, `connect-pg-simple`, `bcrypt`, `csrf-sync`, and `express-rate-limit`. Installed devDependencies: `eslint`, `@eslint/js`, `@stylistic/eslint-plugin`, and `supertest`.

## References

- Render Node version: https://render.com/docs/node-version
- pnpm in CI: https://pnpm.io/continuous-integration
- Render version-pinning article (seen in search results, not opened): https://render.com/articles/pinning-nodejs-python-ruby-versions
