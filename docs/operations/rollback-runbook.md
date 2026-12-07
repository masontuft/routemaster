# Rollback Runbook

Render's rollback commands have not been verified for this service, so these steps roll back through Git and a normal deploy.

## Steps

1. Confirm the problem and note the time. Open `/health`: a 503 means the database, not the code ([runbook](deployment-runbook.md)).
2. Check whether the bad release added a file in `migrations/`.
3. **No new migration:** revert the merge in a pull request and deploy it on Render (automatic deploys have not been verified).
4. **New migration:** do not edit or delete the applied file. Migrations are forward-fix only ([ADR 0008](../adr/0008-schema-as-numbered-sql-migrations.md)), so write a new migration or fix the code to suit the new schema. Older code can break against a newer schema.
5. Verify `/health` returns 200 and repeat the action that failed.
6. Record what happened ([incident response](incident-response.md)).

Restoring a Supabase backup is a last resort. This repo does not record whether a backup exists.
