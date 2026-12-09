# Reviewer Guide

> **AI agents:** this page is a directory. Open only the links your current task needs, never all of them.

## Ten-Minute Review Path

1. [Project summary](project-summary.md): what it does.
2. [Wireframes](../wireframes/README.md): the screens and how they connect.
3. [System overview](../architecture/system-overview.md) and [database ERD](../architecture/database-erd.md).
4. [Decision records](../adr/README.md): why it is built this way.
5. [Security assessment](../security/security-assessment.md) and [test plan](../qa/test-plan.md).
6. [Known limitations](../product/known-limitations.md) and [next steps](next-steps.md).

## Run It Locally

Follow [local development](../setup/local-development.md). `pnpm seed:test` fills the test database with made-up customers, areas, requests and a built route, and `pnpm dev:test` serves it.

## Code Worth Reading

| Topic | File |
| --- | --- |
| Route ordering | `src/routing/engine.js` |
| Safe spreadsheet import | `src/import/` |
| Allowed status changes | `src/utils/transitions.js` |
| Role and CSRF checks | `src/middleware/auth.js`, `src/middleware/csrf.js` |
| Company data isolation | `tests/companyIsolation.test.js` |

## Verify It

`pnpm lint` and `pnpm test` run locally. CI (`.github/workflows/ci.yml`) runs both and a boot check against PostgreSQL 16.
