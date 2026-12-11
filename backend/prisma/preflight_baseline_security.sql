-- Read-only inventory. Auth policies are listed only to identify whether the
-- reported total of 27 includes Supabase-managed objects; they are not part of
-- the application baseline and must not be recreated by Prisma.
SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname IN ('public', 'auth')
ORDER BY tablename, policyname;

SELECT
  c.relname AS tabela,
  c.relrowsecurity AS rls_habilitado,
  c.relforcerowsecurity AS rls_forcado
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;

SELECT
  table_schema,
  table_name,
  grantee,
  privilege_type,
  column_name
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role', 'postgres')
ORDER BY table_name, grantee, privilege_type, column_name;

SELECT
  table_schema,
  table_name,
  column_name,
  grantee,
  privilege_type
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND grantee IN ('PUBLIC', 'anon', 'authenticated', 'service_role', 'postgres')
ORDER BY table_name, column_name, grantee, privilege_type;

SELECT
  pg_get_userbyid(d.defaclrole) AS owner_role,
  n.nspname AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl AS default_acl
FROM pg_default_acl AS d
LEFT JOIN pg_namespace AS n ON n.oid = d.defaclnamespace
WHERE pg_get_userbyid(d.defaclrole) = 'postgres'
  AND (d.defaclnamespace = 0 OR n.nspname = 'public')
ORDER BY schema_name, object_type;
