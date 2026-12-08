-- Anonymous visitors only need read access to public content.
-- RLS remains the row-level boundary; this removes unnecessary table mutation privileges.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
ON ALL TABLES IN SCHEMA public
FROM anon;

REVOKE ALL
ON ALL SEQUENCES IN SCHEMA public
FROM anon;
