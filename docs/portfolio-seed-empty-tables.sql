-- Demo rows for the six tables that were empty in routemaster_test (W14 portfolio video).
-- NOT run by Claude. Review it, then run it yourself against the database you will record from:
--   psql -d routemaster_test -f docs/portfolio-seed-empty-tables.sql
-- Assumes the ids in routemaster_test: company 1, users 1 (owner) and 2 (dispatcher), customer 7 with the
-- Completed service request 7. Safe to run twice: each insert is skipped when its row already exists.
-- Parents already exist, so no insert here depends on another insert in this file.

BEGIN;

-- reviews: one review per request (UNIQUE service_request_id), rating 1 to 5. Request 7 is Completed.
INSERT INTO reviews (service_request_id, customer_id, rating, body)
VALUES (7, 7, 5, 'Quick, on time and the sprinklers started up with no leaks.')
ON CONFLICT (service_request_id) DO NOTHING;

-- import_batches: a record of one spreadsheet import. plan_hash must be 64 lowercase hex characters.
INSERT INTO import_batches (created_by, sheet_id, sheet_name, season_year, plan_hash,
                            customers_created, properties_created, jobs_created, jobs_existing, rows_skipped, company_id)
SELECT 1, 'demo-sheet-2026', 'Customers 2026', 2026, encode(sha256('demo-sheet-2026'::bytea), 'hex'),
       14, 13, 15, 0, 2, 1
WHERE NOT EXISTS (SELECT 1 FROM import_batches WHERE sheet_id = 'demo-sheet-2026');

-- import_mappings: which spreadsheet column feeds which field. UNIQUE(company_id, sheet_id, sheet_name).
-- The columns JSON is a plain demo shape; the import page rewrites it the next time you save a mapping.
INSERT INTO import_mappings (sheet_id, sheet_name, header_row, columns, options, company_id)
VALUES ('demo-sheet-2026', 'Customers 2026', 1,
        '{"name": "A", "phone": "B", "street": "C", "city": "D", "service": "E"}'::jsonb,
        '{}'::jsonb, 1)
ON CONFLICT (company_id, sheet_id, sheet_name) DO NOTHING;

-- contact_messages: status must be 'New' or 'Replied'. A reply sets reply_note, replied_by and replied_at.
INSERT INTO contact_messages (name, email, phone, message, status, reply_note, replied_by, replied_at, company_id)
SELECT 'Jordan Reyes', 'jordan.reyes@example.com', '208-555-0171',
       'Do you service properties outside Idaho Falls?', 'New', NULL, NULL, NULL, 1
WHERE NOT EXISTS (SELECT 1 FROM contact_messages WHERE email = 'jordan.reyes@example.com');

INSERT INTO contact_messages (name, email, phone, message, status, reply_note, replied_by, replied_at, company_id)
SELECT 'Sam Whitaker', 'sam.whitaker@example.com', NULL,
       'Can I move my blowout to next week?', 'Replied',
       'Yes, we moved you to Tuesday. A text is on the way.', 2, now(), 1
WHERE NOT EXISTS (SELECT 1 FROM contact_messages WHERE email = 'sam.whitaker@example.com');

-- audit_log: action is one of email_changed, password_changed, role_changed, user_created (the app rejects others).
-- details never holds a password or hash.
INSERT INTO audit_log (company_id, actor_id, action, target_id, details)
SELECT 1, 1, 'user_created', 2, '{"role": "dispatcher", "email": "dispatcher@example.com"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'user_created' AND target_id = 2);

INSERT INTO audit_log (company_id, actor_id, action, target_id, details)
SELECT 1, 1, 'role_changed', 2, '{"from": "customer", "to": "dispatcher"}'::jsonb
WHERE NOT EXISTS (SELECT 1 FROM audit_log WHERE action = 'role_changed' AND target_id = 2);

-- app_settings: key must be lowercase letters and underscores, value at most 100 characters.
-- allow_tentative_booking is the app's only setting: "on" or "off". PK is (company_id, key).
INSERT INTO app_settings (key, value, updated_by, company_id)
VALUES ('allow_tentative_booking', 'on', 1, 1)
ON CONFLICT (company_id, key) DO NOTHING;

-- customers with no requests: gives Query 4 (left join) several rows. Skipped if the email already exists.
-- name_normalized is the lowercase name and phone_normalized is digits only, matching the other customers.
INSERT INTO customers (name, name_normalized, phone, phone_normalized, email, company_id)
SELECT v.name, lower(v.name), v.phone, regexp_replace(v.phone, '\D', '', 'g'), v.email, 1
FROM (VALUES
    ('Nora Fielding', '208-555-0181', 'nora.fielding@example.com'),
    ('Caleb Jensen',  '208-555-0182', 'caleb.jensen@example.com'),
    ('Mina Okafor',   '208-555-0183', 'mina.okafor@example.com'),
    ('Ben Starling',  '208-555-0184', 'ben.starling@example.com')
) AS v(name, phone, email)
WHERE NOT EXISTS (SELECT 1 FROM customers c WHERE c.email = v.email);

COMMIT;

-- OPTIONAL, run after the block above: prices are all $0 in the seed, so Query 1 shows 0.00 and Query 5 shows no revenue.
-- This sets realistic prices and copies the price onto Scheduled and Completed requests that have no amount yet.
BEGIN;
UPDATE service_types
SET price_cents = CASE name WHEN 'Sprinkler Blowout' THEN 8500 WHEN 'Sprinkler Startup' THEN 6500 ELSE price_cents END
WHERE company_id = 1;
UPDATE service_requests sr
SET amount_cents = st.price_cents
FROM service_types st
WHERE st.id = sr.service_type_id AND sr.amount_cents IS NULL
  AND sr.status_id IN (SELECT id FROM request_statuses WHERE name IN ('Scheduled', 'Completed'));
COMMIT;

-- Check afterwards: every one of these should be 1 or more.
SELECT 'reviews' AS table_name, COUNT(*) AS row_count FROM reviews
UNION ALL SELECT 'import_batches', COUNT(*) FROM import_batches
UNION ALL SELECT 'import_mappings', COUNT(*) FROM import_mappings
UNION ALL SELECT 'contact_messages', COUNT(*) FROM contact_messages
UNION ALL SELECT 'audit_log', COUNT(*) FROM audit_log
UNION ALL SELECT 'app_settings', COUNT(*) FROM app_settings;
