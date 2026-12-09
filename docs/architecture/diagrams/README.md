# Diagrams

> **AI agents:** this page is a directory. Open only the links your current task needs, never all of them.

Diagrams live as Mermaid blocks in sibling docs, so they stay in git and GitHub renders them:

- [System context and components](../system-overview.md)
- [Company workspaces](../company-workspaces.md)
- [Data flow](../data-flow.md)
- [Customer lifecycle](../../process/customer-lifecycle.md)
- [Screen flow and wireframes](../../wireframes/README.md)
- The database ERD is a Mermaid block made from the migrations: [database-erd.md](../database-erd.md). Run `pnpm schema` after a migration; a test fails if it is out of date.

The ERD image the course requires is not exported ([#29](https://github.com/masontuft/routemaster/issues/29)). GitHub renders the Mermaid diagram.
