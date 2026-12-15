-- Routemaster W14 portfolio queries for DataGrip (PostgreSQL, database routemaster_test).
-- Click inside one statement and press Ctrl+Enter (Cmd+Enter on Mac) to run just that one.
-- Statements are separated by a blank line and a semicolon, so DataGrip picks the right one.

-- ============================================================
-- Every table has data (row counts)
-- ============================================================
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
UNION ALL SELECT 'app_settings', COUNT(*) FROM app_settings;;

-- ============================================================
-- Query 1. Function (Week 6): readable work list with dollars and days away
-- ============================================================
SELECT UPPER(c.name)                          AS customer,
       st.name                                AS service,
       ROUND(st.price_cents / 100.0, 2)       AS price_dollars,
       TO_CHAR(sr.preferred_date, 'Mon DD, YYYY') AS preferred,
       sr.preferred_date - CURRENT_DATE       AS days_away
FROM service_requests sr
JOIN customers c      ON c.id  = sr.customer_id
JOIN service_types st ON st.id = sr.service_type_id
ORDER BY sr.preferred_date;

-- ============================================================
-- Query 2. Inner join (Week 7): the day's work order
-- ============================================================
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

-- ============================================================
-- Query 3. Conditional logic (Week 8): next action per request
-- ============================================================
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

-- ============================================================
-- Query 4. Outer join (Week 9): customers who have never requested a service
-- ============================================================
SELECT c.name, c.phone, c.email
FROM customers c
LEFT JOIN service_requests sr ON sr.customer_id = c.id
WHERE sr.id IS NULL;

-- ============================================================
-- Query 5. Aggregate + GROUP BY (Week 10): jobs and revenue per service
-- ============================================================
SELECT st.name                                  AS service,
       COUNT(sr.id)                             AS jobs,
       ROUND(SUM(sr.amount_cents) / 100.0, 2)   AS revenue_dollars,
       ROUND(AVG(sr.amount_cents) / 100.0, 2)   AS avg_job_dollars
FROM service_types st
JOIN service_requests sr ON sr.service_type_id = st.id
GROUP BY st.name
HAVING COUNT(sr.id) >= 1
ORDER BY jobs DESC;

-- ============================================================
-- Query 6. Subquery (Week 11): repeat customers (more requests than average)
-- ============================================================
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

-- Query 6, simpler version (customers who ordered a Sprinkler Blowout)
SELECT name
FROM customers
WHERE id IN (SELECT customer_id
             FROM service_requests
             WHERE service_type_id = (SELECT id FROM service_types WHERE name = 'Sprinkler Blowout'));

-- ============================================================
-- Query 7. Window function (Week 12): running miles and longest-leg rank per route
-- ============================================================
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

