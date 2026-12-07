# Performance

No load or response-time measurements exist, and none are stated here. Do not add numbers until a command has produced them.

## Limits Built into the Code

| Area | Limit |
| --- | --- |
| Spreadsheet import | Download and parse stop at 5 MiB ([threat model](../security/threat-model.md)) |
| Bulk links and Messenger batches | 500 customers in one batch |
| Map lookups | 15 addresses per click; each point is saved so it is looked up once |
| Route ordering | Nearest-neighbor plus 2-opt, one route per day ([ADR 0013](../adr/0013-route-ordering-and-map-lookups.md)) |

## Still to Measure

- Response times on the deployed service.
- Route building and import with a full season of data.
- The effect of the Supabase free plan, which can pause an inactive project.
