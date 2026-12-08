-- Add missing B-tree indexes on referencing columns for public-schema foreign keys.
-- Existing indexes are detected by their leading key columns; no duplicate indexes are created.
DO $$
DECLARE
  fk record;
  index_name text;
BEGIN
  FOR fk IN
    SELECT
      c.conrelid::regclass AS table_ref,
      c.conrelid::regclass::text AS table_name,
      c.conname,
      c.conkey,
      string_agg(format('%I', a.attname), ', ' ORDER BY u.ord) AS columns_sql,
      string_agg(a.attname, '_' ORDER BY u.ord) AS columns_name
    FROM pg_constraint c
    CROSS JOIN LATERAL unnest(c.conkey) WITH ORDINALITY AS u(attnum, ord)
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid
     AND a.attnum = u.attnum
    WHERE c.contype = 'f'
      AND c.connamespace = 'public'::regnamespace
    GROUP BY c.conrelid, c.conname, c.conkey
    HAVING NOT EXISTS (
      SELECT 1
      FROM pg_index i
      JOIN pg_class idx ON idx.oid = i.indexrelid
      JOIN pg_am am ON am.oid = idx.relam
      WHERE i.indrelid = c.conrelid
        AND i.indisvalid
        AND i.indisready
        AND i.indpred IS NULL
        AND am.amname = 'btree'
        AND i.indnkeyatts >= cardinality(c.conkey)
        AND (
          SELECT array_agg(i.indkey[k]::smallint ORDER BY k)
          FROM generate_subscripts(c.conkey, 1) AS k
        ) = c.conkey
    )
    ORDER BY c.conrelid::regclass::text, c.conname
  LOOP
    index_name := left(
      'idx_' || replace(fk.table_name, '.', '_') || '_' || fk.columns_name || '_fk',
      63
    );
    EXECUTE format(
      'CREATE INDEX IF NOT EXISTS %I ON %s (%s)',
      index_name,
      fk.table_ref,
      fk.columns_sql
    );
  END LOOP;
END
$$;
