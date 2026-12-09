# Database Schema

Made from the migrations by `pnpm schema`. Do not edit it by hand.
`?` means the column can be null. `->` is a foreign key. Defaults, checks and indexes are only in `migrations/`.

- **access_links**: id int4 PK; customer_id int4 -> customers.id; token_hash bpchar UNIQUE; expires_at timestamptz; revoked_at timestamptz?; created_by int4? -> users.id; created_at timestamptz; link_batch_id int4? -> link_batches.id
- **app_settings**: key text; value text; updated_by int4? -> users.id; updated_at timestamptz; company_id int4 -> companies.id; PK(company_id, key)
- **area_days**: subdivision_id int4 -> subdivisions.id; day date; PK(subdivision_id, day)
- **audit_log**: id int4 PK; company_id int4 -> companies.id; actor_id int4? -> users.id; action text; target_id int4? -> users.id; details jsonb; created_at timestamptz
- **companies**: id int4 PK; name text; slug text UNIQUE; created_at timestamptz; phone text?
- **contact_messages**: id int4 PK; name text; email text; phone text?; message text; status text; reply_note text?; replied_by int4? -> users.id; replied_at timestamptz?; created_at timestamptz; company_id int4 -> companies.id
- **customers**: id int4 PK; user_id int4? UNIQUE -> users.id; name text; name_normalized text; phone text?; phone_normalized text?; email text?; created_at timestamptz; import_batch_id int4? -> import_batches.id; company_id int4 -> companies.id; UNIQUE(id, company_id)
- **import_batches**: id int4 PK; created_by int4? -> users.id; sheet_id text; sheet_name text; season_year int4; plan_hash bpchar; customers_created int4; properties_created int4; jobs_created int4; jobs_existing int4; rows_skipped int4; created_at timestamptz; company_id int4 -> companies.id
- **import_mappings**: id int4 PK; sheet_id text; sheet_name text; header_row int4; columns jsonb; options jsonb; updated_at timestamptz; company_id int4 -> companies.id; UNIQUE(company_id, sheet_id, sheet_name)
- **leads**: id int4 PK; name text; name_normalized text; phone text; phone_normalized text; address text; address_normalized text; customer_id int4? -> customers.id; created_at timestamptz; company_id int4 -> companies.id; UNIQUE(company_id, name_normalized, phone_normalized, address_normalized); UNIQUE(id, company_id)
- **link_batches**: id int4 PK; subdivision_id int4? -> subdivisions.id; created_by int4? -> users.id; days int4; links_created int4; skipped_no_phone int4; skipped_active int4; created_at timestamptz; company_id int4 -> companies.id
- **messenger_batch_recipients**: id int4 PK; batch_id int4 -> messenger_batches.id; customer_id int4 -> customers.id; status text; access_link_id int4? -> access_links.id; sent_at timestamptz?; error text?; UNIQUE(batch_id, customer_id)
- **messenger_batches**: id int4 PK; created_by int4? -> users.id; token_hash bpchar UNIQUE; message_template text; link_days int4; fetch_expires_at timestamptz; results_expires_at timestamptz; fetched_at timestamptz?; created_at timestamptz; company_id int4 -> companies.id; restaged_from int4? UNIQUE -> messenger_batches.id
- **properties**: id int4 PK; customer_id int4 -> customers.id; street text; city text?; zip text?; address_normalized text; notes text?; created_at timestamptz; subdivision_id int4? -> subdivisions.id; import_batch_id int4? -> import_batches.id; latitude float8?; longitude float8?; geocode_status text; geocoded_at timestamptz?
- **request_statuses**: id int4 PK; name text UNIQUE; sort_order int4
- **reviews**: id int4 PK; service_request_id int4 UNIQUE -> service_requests.id; customer_id int4 -> customers.id; rating int4; body text; hidden bool; created_at timestamptz; updated_at timestamptz
- **roles**: id int4 PK; name text UNIQUE
- **route_stops**: route_id int4 -> routes.id; position int4; service_request_id int4 -> service_requests.id; leg_miles numeric; leg_minutes int4; arrive_minutes int4; depart_minutes int4; PK(route_id, position); UNIQUE(route_id, service_request_id)
- **routes**: id int4 PK; route_day date; created_by int4? -> users.id; start_address text; start_lat float8; start_lng float8; start_time bpchar; service_minutes int4; total_miles numeric; travel_minutes int4; created_at timestamptz; company_id int4 -> companies.id; UNIQUE(company_id, route_day)
- **schema_migrations**: name text PK; applied_at timestamptz
- **service_requests**: id int4 PK; customer_id int4?; property_id int4? -> properties.id; service_type_id int4 -> service_types.id; status_id int4 -> request_statuses.id; preferred_date date; notes text?; created_at timestamptz; updated_at timestamptz; scheduled_date date?; referred_by text?; import_batch_id int4? -> import_batches.id; amount_cents int4?; tentative bool; lead_id int4?; company_id int4 -> companies.id; FK(customer_id, company_id) -> customers(id, company_id); FK(lead_id, company_id) -> leads(id, company_id)
- **service_types**: id int4 PK; name text; price_cents int4; active bool; company_id int4 -> companies.id; UNIQUE(company_id, name)
- **session**: sid varchar PK; sess json; expire timestamp
- **status_history**: id int4 PK; service_request_id int4 -> service_requests.id; status_id int4 -> request_statuses.id; changed_by int4? -> users.id; note text?; changed_at timestamptz
- **subdivisions**: id int4 PK; name text; name_normalized text; city text?; company_id int4 -> companies.id; UNIQUE(company_id, name_normalized)
- **users**: id int4 PK; email text? UNIQUE; password_hash text?; role_id int4 -> roles.id; created_at timestamptz; company_id int4 -> companies.id
