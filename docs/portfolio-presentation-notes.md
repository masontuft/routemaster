# W14 Portfolio Project: Presentation Notes (Routemaster Database)

Video limit: **under 12 minutes** (10 pts). Target about 11:00 so there is room for a stumble.
Everything below is built from `docs/schemas/schema.md`, `docs/architecture/database-erd.md` and `migrations/`. The queries have **not** been run against a live database yet. Run each one before you record.

---

## 0. Decisions (approved as is by Mason; items 3 and 4 still need work before recording)

| # | Issue | Why it matters | What to do |
| --- | --- | --- | --- |
| 1 | The assignment and tutorials use **local MySQL** (password "student"). Routemaster uses **PostgreSQL** (Supabase in production, local Postgres in dev). | The Streamlit setup tutorial connects to MySQL. | Connect Streamlit to your **local Postgres** with `psycopg2`, and say so on camera. Or ask your instructor whether Postgres is acceptable. The SQL below is Postgres. MySQL differences are noted per query. |
| 2 | The ERD has **26 real tables**, not 10 (plus `session` and `schema_migrations`, which are plumbing). | "At least 10" is met, but a 26-box diagram is hard to explain in 2 minutes. | Show the full ERD, then say you will focus on the core tables (see Section 2). Do not apologise for having more. |
| 3 | **Every table must have data.** Seed data (`pnpm seed`, `src/db/seedTestData.js`) probably leaves some tables empty: `audit_log`, `reviews`, `contact_messages`, `messenger_batches`, `messenger_batch_recipients`, `import_mappings`, `link_batches`, `access_links`. | 30 pts ride on this. | Run the row-count query in Section 3. Fill any table showing 0. |
| 4 | The **Streamlit app does not exist in the repo yet.** | 60 pts. | Build it as a separate small project (for example `~/streamlit-portfolio/app.py`), not inside Routemaster. Section 5 has the plan. |

**Approved scope:** Mason has approval to use the whole Routemaster project as the database showcase. That means the full 26-table schema, the real seed data and the live app can all be shown. In the opening you can say that the database powers a working web app (customer requests, dispatcher day board, timed routes), and optionally flash the app for 10 to 15 seconds. Do not spend more than that, because the rubric scores the database, queries and Streamlit app.

Also: the **ERD file must be submitted**, not only shown. Export `docs/architecture/database-erd.md` (the Mermaid diagram) to PNG or PDF and upload it with the video.

---

## 1. Opening: database theme recap (about 0:45)

**Say:**
- "Routemaster is a database for **seasonal service companies**, such as sprinkler blowout and startup businesses. Their problem: customers live in a spreadsheet, requests come in by text, and the owner plans each day's drive by hand."
- "The database stores **companies, their users, customers, properties, service requests, and the routes built from those requests**."
- "It is multi-tenant: nearly every table carries a `company_id`, so one company never sees another's data."
- "Three roles: owner, dispatcher, customer."

**Key entities to name:** customers, properties, service_requests, request_statuses, service_types, routes, route_stops.

---

## 2. ERD walkthrough (about 1:45), 30 pts

Show the Mermaid diagram from `docs/architecture/database-erd.md`. Then zoom into the **core chain**:

```
companies -> customers -> properties -> service_requests -> route_stops <- routes
                                          |-> request_statuses, service_types
                                          |-> status_history, reviews
```

**Points to make, in order:**
1. **One-to-many:** a customer has many properties; a property has many service requests.
2. **Lookup tables:** `request_statuses`, `service_types` and `roles` hold names once, and other tables point at them by id. Nothing repeats "Scheduled" as text on every row.
3. **Many-to-many via a junction table:** `routes` and `service_requests` are many-to-many, resolved by `route_stops`. Its composite PK is `(route_id, position)` and it has `UNIQUE(route_id, service_request_id)`, so a request cannot appear twice on one route.
4. **History table:** `status_history` is a log of every status change, instead of overwriting one column.
5. **Composite foreign key:** `service_requests (customer_id, company_id) -> customers (id, company_id)`. This makes it impossible for a request to point at a customer from a different company. This is a good "I went beyond the basics" moment.
6. **Self-reference:** `messenger_batches.restaged_from -> messenger_batches.id`.

### 3NF talking points (rubric: "Meets" needs proper third normal form)

Be ready to say why it is in 3NF:
- Every non-key column depends on the key, the whole key, and nothing but the key.
- Customer contact details live in `customers` only. Property addresses live in `properties`. Neither is copied into `service_requests`. Migration 026 even dropped the contact columns from requests for this reason.
- Status names and service names are in lookup tables.

**Be honest about deliberate exceptions** in case an instructor asks:
- `name_normalized`, `phone_normalized`, `address_normalized` are **derived columns**. They are stored so duplicate matching and imports are fast and indexable. This is intentional denormalization, not an accident.
- `service_requests.amount_cents` stores the price **at the time of the job**, even though `service_types.price_cents` exists. Prices change, and old jobs must keep what was charged. It is a snapshot, not redundancy.
- `subdivisions.city` and `properties.city` both exist. Mention it only if asked.
- `import_batches` stores summary counts (`customers_created`, and so on). Those are a point-in-time record of an import, not live aggregates.

---

## 3. Data loaded in every table (about 1:15), 30 pts

Run this on camera. It shows every table has rows.

```sql
SELECT 'companies' AS table_name, COUNT(*) AS row_count FROM companies
UNION ALL SELECT 'roles', COUNT(*) FROM roles
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'customers', COUNT(*) FROM customers
UNION ALL SELECT 'subdivisions', COUNT(*) FROM subdivisions
UNION ALL SELECT 'area_days', COUNT(*) FROM area_days
UNION ALL SELECT 'properties', COUNT(*) FROM properties
UNION ALL SELECT 'service_types', COUNT(*) FROM service_types
UNION ALL SELECT 'request_statuses', COUNT(*) FROM request_statuses
UNION ALL SELECT 'leads', COUNT(*) FROM leads
UNION ALL SELECT 'service_requests', COUNT(*) FROM service_requests
UNION ALL SELECT 'status_history', COUNT(*) FROM status_history
UNION ALL SELECT 'reviews', COUNT(*) FROM reviews
UNION ALL SELECT 'routes', COUNT(*) FROM routes
UNION ALL SELECT 'route_stops', COUNT(*) FROM route_stops
UNION ALL SELECT 'access_links', COUNT(*) FROM access_links
UNION ALL SELECT 'link_batches', COUNT(*) FROM link_batches
UNION ALL SELECT 'messenger_batches', COUNT(*) FROM messenger_batches
UNION ALL SELECT 'messenger_batch_recipients', COUNT(*) FROM messenger_batch_recipients
UNION ALL SELECT 'import_batches', COUNT(*) FROM import_batches
UNION ALL SELECT 'import_mappings', COUNT(*) FROM import_mappings
UNION ALL SELECT 'contact_messages', COUNT(*) FROM contact_messages
UNION ALL SELECT 'audit_log', COUNT(*) FROM audit_log
UNION ALL SELECT 'app_settings', COUNT(*) FROM app_settings;
```

If you pick the "10 tables" framing, trim this list to your core ten. Otherwise list all of them, since the rubric says "every table".

**Say about loading order (this is what the points test):** "Parents load before children. `companies` and `roles` first, then `users`, `customers`, `properties`, and only then `service_requests`. If I try to insert a request with a customer id that does not exist, the foreign key rejects it."

**Optional 20-second demo of a constraint** (shows you understand keys):
```sql
INSERT INTO service_requests (customer_id, property_id, service_type_id, status_id, preferred_date, company_id)
VALUES (999999, 1, 1, 1, CURRENT_DATE, 1);
-- ERROR: violates foreign key constraint
```
Expect the error and explain it. Roll back or run it in a transaction.

**Fill empty tables** with small hand-written `INSERT`s. Keep notes of any you add. Tables with a company key need `company_id = 1` (the default company; see `src/config/company.js`).

---

## 4. The seven queries (about 5:30 total, about 45 seconds each), 70 pts

For each: **(1) business purpose, (2) walk the syntax like the viewer is a beginner, (3) run it and point at the result.** The rubric scores "meaningful and realistic" (5) and "executes correctly" (5) separately. Say the business use case out loud first.

> Verify column names against `docs/schemas/schema.md` before recording. Adjust if a query returns zero rows.

### Query 1: Function (Week 6)

**Business use:** the dispatcher wants a readable list of what is booked, with prices in dollars and a countdown to the preferred date. Raw data is cents and raw dates.

```sql
SELECT UPPER(c.name)                          AS customer,
       st.name                                AS service,
       ROUND(st.price_cents / 100.0, 2)       AS price_dollars,
       TO_CHAR(sr.preferred_date, 'Mon DD, YYYY') AS preferred,
       sr.preferred_date - CURRENT_DATE       AS days_away
FROM service_requests sr
JOIN customers c      ON c.id  = sr.customer_id
JOIN service_types st ON st.id = sr.service_type_id
ORDER BY sr.preferred_date;
```

**Explain:** a function takes a value in and returns a value. `UPPER` changes case, `ROUND(x, 2)` rounds to two decimals, `TO_CHAR` formats a date as text, `CURRENT_DATE` is today. "Prices are stored in cents as whole numbers to avoid rounding errors, so I divide by 100.0 and round."

**Keep it simple:** to keep this a pure Week 6 query, you can remove the joins and use `service_types` alone (`UPPER(name)`, `ROUND(price_cents / 100.0, 2)`).
*MySQL:* `DATE_FORMAT(sr.preferred_date, '%b %d, %Y')` and `DATEDIFF(sr.preferred_date, CURDATE())`.

### Query 2: Inner join (Week 7)

**Business use:** the day's work order. Which customer, at which address, needs which service, and what is its status. Data lives in four tables, so one table cannot answer it.

```sql
SELECT c.name        AS customer,
       p.street, p.city,
       st.name       AS service,
       rs.name       AS status
FROM service_requests sr
INNER JOIN customers c        ON c.id  = sr.customer_id
INNER JOIN properties p       ON p.id  = sr.property_id
INNER JOIN service_types st   ON st.id = sr.service_type_id
INNER JOIN request_statuses rs ON rs.id = sr.status_id
ORDER BY rs.sort_order, c.name;
```

**Explain:** `ON` says which column in one table matches which column in the other, usually foreign key to primary key. An inner join keeps only rows that match on **both** sides. A request with no matching customer would disappear, which is fine here because the schema guarantees matched requests have both.

### Query 3: Conditional logic (Week 8)

**Business use:** label each request for the dispatcher so they know what needs action without reading statuses.

```sql
SELECT c.name,
       rs.name AS status,
       CASE
           WHEN rs.name = 'Completed'            THEN 'Done'
           WHEN rs.name = 'Cancelled'            THEN 'Closed'
           WHEN sr.scheduled_date IS NOT NULL    THEN 'Booked for ' || sr.scheduled_date
           WHEN sr.preferred_date < CURRENT_DATE THEN 'Overdue: call customer'
           ELSE 'Needs scheduling'
       END AS next_action
FROM service_requests sr
JOIN customers c        ON c.id  = sr.customer_id
JOIN request_statuses rs ON rs.id = sr.status_id;
```

**Explain:** `CASE` is SQL's if / else-if. It checks the `WHEN`s top to bottom and returns the first one that is true, with `ELSE` as the fallback. Order matters: say that out loud.
*MySQL:* use `CONCAT('Booked for ', sr.scheduled_date)` instead of `||`.

### Query 4: Outer join (Week 9)

**Business use:** find customers who have **never** requested a service. These are the people to text for next season. An inner join would hide exactly the rows we want.

```sql
SELECT c.name, c.phone, c.email
FROM customers c
LEFT JOIN service_requests sr ON sr.customer_id = c.id
WHERE sr.id IS NULL;
```

**Explain:** a `LEFT JOIN` keeps **every** customer from the left table. Where there is no matching request, the request columns come back `NULL`. Filtering for `sr.id IS NULL` leaves only customers with no requests. Say "this is the key difference from an inner join".

**Data check:** if this returns zero rows, add one customer with no requests, which also helps the "every table has data" story.

### Query 5: Aggregate function with GROUP BY (Week 10)

**Business use:** the owner wants to know how many jobs each service has and how much revenue each brings in.

```sql
SELECT st.name                                  AS service,
       COUNT(sr.id)                             AS jobs,
       ROUND(SUM(sr.amount_cents) / 100.0, 2)   AS revenue_dollars,
       ROUND(AVG(sr.amount_cents) / 100.0, 2)   AS avg_job_dollars
FROM service_types st
JOIN service_requests sr ON sr.service_type_id = st.id
GROUP BY st.name
HAVING COUNT(sr.id) >= 1
ORDER BY jobs DESC;
```

**Explain:** `GROUP BY` collapses rows with the same service into one row. `COUNT`, `SUM` and `AVG` then calculate across each group. `HAVING` filters **groups** after aggregating, where `WHERE` filters rows before. Mention that `NULL` amounts are ignored by `SUM`/`AVG`.

**Data check:** `amount_cents` is nullable and may be empty in seed data. If revenue shows NULL, either set amounts on a few completed requests or change the metric to `COUNT` per status.

### Query 6: Subquery (Week 11)

**Business use:** find "repeat customers", meaning customers with more requests than the average customer. These are candidates for a loyalty offer.

```sql
SELECT c.name, c.email
FROM customers c
WHERE (SELECT COUNT(*)
       FROM service_requests sr
       WHERE sr.customer_id = c.id)
      >
      (SELECT AVG(request_count)
       FROM (SELECT COUNT(*) AS request_count
             FROM service_requests
             GROUP BY customer_id) AS per_customer);
```

**Simpler version if that feels heavy on camera:**
```sql
SELECT name
FROM customers
WHERE id IN (SELECT customer_id
             FROM service_requests
             WHERE service_type_id = (SELECT id FROM service_types WHERE name = 'Sprinkler Blowout'));
```

**Explain:** a subquery is a query inside a query. The inner query runs first and hands its result to the outer one. `IN (...)` means "matches any value in this list". Seed data has one request per customer, so the average-based version may return no rows. Use the simpler one, or add a few repeat requests.

### Query 7: Window function (Week 12)

**Business use:** on a built route, show the running mileage and arrival order. This lets the owner see how far into the day each stop falls, and which leg is the longest, without losing the individual stops.

```sql
SELECT r.route_day,
       rs.position                                   AS stop_no,
       c.name                                        AS customer,
       rs.leg_miles,
       SUM(rs.leg_miles) OVER (PARTITION BY rs.route_id
                               ORDER BY rs.position) AS miles_so_far,
       RANK() OVER (PARTITION BY rs.route_id
                    ORDER BY rs.leg_miles DESC)      AS longest_leg_rank
FROM route_stops rs
JOIN routes r           ON r.id  = rs.route_id
JOIN service_requests sr ON sr.id = rs.service_request_id
JOIN customers c        ON c.id  = sr.customer_id
ORDER BY r.route_day, rs.position;
```

**Explain:** a window function calculates across related rows **without collapsing them**. That is the contrast with `GROUP BY` from Query 5: "GROUP BY gives one row per group; a window function keeps every row and adds a column." `PARTITION BY` restarts the calculation for each route, and `ORDER BY` inside `OVER` makes the sum a running total.

**Data check:** requires a built route (the seed creates one for tomorrow with 3 stops). If it is empty, re-run `pnpm seed`.

---

## 5. Streamlit app (about 2:00), 60 pts

### Requirements
- **INSERT (40 pts):** a button inserts one row into one of your tables, then the app lists the table to prove it. The tutorial emphasises Section 2 (the connection and the insert pattern).
- **Report query (20 pts):** a text box fills in a `WHERE` clause for one of the seven queries, and a button runs it.

### Suggested design
- **INSERT target: `service_types`** (name, price in cents). It has only three columns to supply (`name`, `price_cents`, `company_id`), no derived `_normalized` columns, and no deep parent chain. `customers` and `subdivisions` would need you to compute `name_normalized` yourself, and `service_requests` needs several valid parents.
- **Report query: Query 2 (inner join)** with `WHERE c.name ILIKE %s`, or Query 4 filtered by name.

### Skeleton (Postgres)

```python
import streamlit as st
import psycopg2
import pandas as pd

def get_conn():
    return psycopg2.connect(host="localhost", dbname="routemaster", user="...", password="...")

st.title("Routemaster Admin")

# --- INSERT ---
st.header("Add a service type")
name = st.text_input("Service name")
price = st.number_input("Price (dollars)", min_value=0.0, step=1.0)
if st.button("Add service"):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            "INSERT INTO service_types (name, price_cents, company_id) VALUES (%s, %s, %s)",
            (name, int(price * 100), 1),
        )
    st.success("Inserted")

with get_conn() as conn:
    st.dataframe(pd.read_sql("SELECT * FROM service_types ORDER BY id", conn))

# --- REPORT QUERY WITH WHERE ---
st.header("Find requests by customer name")
term = st.text_input("Customer name contains")
if st.button("Run query"):
    sql = """SELECT c.name, p.street, st.name AS service, rs.name AS status
             FROM service_requests sr
             JOIN customers c ON c.id = sr.customer_id
             JOIN properties p ON p.id = sr.property_id
             JOIN service_types st ON st.id = sr.service_type_id
             JOIN request_statuses rs ON rs.id = sr.status_id
             WHERE c.name ILIKE %s"""
    with get_conn() as conn:
        st.dataframe(pd.read_sql(sql, conn, params=(f"%{term}%",)))
```

### Things to say on camera
- **Parameterised queries (`%s`)**: the user's text is passed separately from the SQL, so typing `'; DROP TABLE...` cannot run. Never build the SQL with an f-string. This is a strong point to make.
- **Connection**: Streamlit reruns the whole script on every click, so the insert is inside `if st.button(...)` and the table listing runs after it, which is why the new row shows up.
- **Constraints in action**: `UNIQUE(company_id, name)` on `service_types` means inserting the same service twice raises an error. Show it, or wrap the insert in `try/except psycopg2.errors.UniqueViolation` and show `st.error(...)`.
- **Credentials**: do not hard-code the password in a file you submit. Use `st.secrets` or an environment variable.
- **Cleanup**: delete the demo row after recording, or use a name like "Demo Service" so it is clearly test data.

---

## 6. Suggested timeline (11:15 total)

| Time | Segment | Pts |
| --- | --- | --- |
| 0:00 to 0:45 | Theme recap | n/a |
| 0:45 to 2:30 | ERD walkthrough, 3NF, mention submitted file | 30 |
| 2:30 to 3:45 | Row counts for every table plus one FK demo | 30 |
| 3:45 to 9:15 | Seven queries, about 45 seconds each | 70 |
| 9:15 to 11:00 | Streamlit insert plus report query | 60 |
| 11:00 to 11:15 | One-sentence close | n/a |

**Time-saving tips**
- Pre-type all seven queries in saved tabs or a `.sql` file. The rubric explicitly allows it.
- Spend the time on **explaining**, not typing. Each query needs its business use said first.
- Do a full dry run with a timer. Trim Query 6 or the 3NF section first if you run long.

## 7. Submission checklist

- [ ] Video under 12:00
- [ ] ERD file exported (PNG/PDF) and **uploaded** with the submission
- [ ] Row-count query shows nothing at 0
- [ ] All seven queries run and return rows (functions, inner join, CASE, outer join, aggregate + GROUP BY, subquery, window)
- [ ] Each query explained for a beginner, with the business purpose stated first
- [ ] Streamlit INSERT works and the listing shows the new row
- [ ] Streamlit WHERE text box works with a button
- [ ] No passwords visible on screen
- [x] Postgres in place of MySQL, 26 tables, and the separate Streamlit project: approved as is by Mason
