-- Run this through both DATABASE_URL and DIRECT_URL without printing either URL.
-- It is read-only and reports the effective login, RLS behavior and access.
SELECT
  current_user AS database_role,
  session_user AS session_role,
  role.rolsuper AS is_superuser,
  role.rolbypassrls AS bypasses_rls,
  pg_get_userbyid(table_owner.relowner) AS proposals_owner,
  (table_owner.relowner = role.oid) AS owns_propostas,
  has_table_privilege(current_user, 'public.propostas', 'SELECT') AS can_read_propostas,
  has_table_privilege(current_user, 'public.propostas', 'INSERT') AS can_insert_propostas,
  has_table_privilege(current_user, 'public.propostas', 'UPDATE') AS can_update_propostas,
  has_table_privilege(current_user, 'public.propostas', 'DELETE') AS can_delete_propostas
FROM pg_roles AS role
JOIN pg_class AS table_owner ON table_owner.oid = 'public.propostas'::regclass
WHERE role.rolname = current_user;

