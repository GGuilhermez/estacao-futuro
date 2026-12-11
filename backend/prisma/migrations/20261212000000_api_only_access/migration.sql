-- All application data is accessed through the Estação Futuro API.
-- Migrations must run as the verified postgres schema owner. The backend
-- DATABASE_URL login must separately be verified for table access and RLS
-- bypass/ownership. These REVOKEs do not target postgres.

DO $$
BEGIN
  IF current_user IN ('anon', 'authenticated', 'service_role') THEN
    RAISE EXCEPTION 'Run application migrations with the database owner, not a Supabase Data API role.';
  END IF;
END;
$$;

-- A schema-local REVOKE cannot cancel privileges supplied by a global
-- default ACL. Stop rather than silently leaving future public tables open;
-- the preflight inventory must be reviewed before choosing broader cleanup.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_default_acl AS defaults
    CROSS JOIN LATERAL aclexplode(defaults.defaclacl) AS acl
    LEFT JOIN pg_roles AS granted_role ON granted_role.oid = acl.grantee
    WHERE defaults.defaclrole = 'postgres'::regrole
      AND defaults.defaclnamespace = 0
      AND defaults.defaclobjtype = 'r'
      AND (
        acl.grantee = 0
        OR granted_role.rolname IN ('anon', 'authenticated', 'service_role')
      )
  ) THEN
    RAISE EXCEPTION 'Global table default ACLs exist for PUBLIC or Supabase API roles; review preflight_baseline_security.sql before applying API-only access.';
  END IF;
END;
$$;

ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secretarias ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.desafios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.membros_equipe ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.propostas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projetos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.criterios_avaliacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avaliacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notas_avaliacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.etapas_projeto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entregas_projeto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.indicadores_impacto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memoria_institucional ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projetos_piloto ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.propostas_versoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.designacoes_avaliacao ENABLE ROW LEVEL SECURITY;

-- Remove direct Data API access, including inherited TRUNCATE privileges.
-- The application database owner retains its normal owner privileges.
DO $$
DECLARE
  app_table TEXT;
  api_role TEXT;
BEGIN
  IF current_user <> 'postgres' THEN
    RAISE EXCEPTION 'Run this migration as the verified postgres schema owner.';
  END IF;

  -- Prevent the currently observed postgres default ACL from re-granting
  -- TRUNCATE and other table privileges on future application tables.
  FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %I',
        api_role
      );
    END IF;
  END LOOP;

  -- PUBLIC is a separate PostgreSQL grantee, not an alias for the Supabase
  -- Data API roles. Revoke any existing/default table access for it too.
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL ON TABLES FROM PUBLIC;

  FOREACH app_table IN ARRAY ARRAY[
    'usuarios', 'secretarias', 'desafios', 'equipes', 'membros_equipe',
    'propostas', 'projetos', 'criterios_avaliacao', 'avaliacoes',
    'notas_avaliacao', 'etapas_projeto', 'entregas_projeto',
    'indicadores_impacto', 'memoria_institucional', 'projetos_piloto',
    'propostas_versoes', 'designacoes_avaliacao'
  ] LOOP
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM %I', app_table, api_role);
      END IF;
    END LOOP;

    EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC', app_table);

    -- PostgreSQL also revokes the table's column-level ACLs when table-level
    -- privileges are revoked, so both table and column grants are removed.
  END LOOP;
END;
$$;

-- Policies are unnecessary for the API-only data path and can become unsafe
-- if someone later restores table grants without reviewing row scope.
DO $$
DECLARE
  existing_policy RECORD;
  app_table TEXT;
BEGIN
  FOREACH app_table IN ARRAY ARRAY[
    'usuarios', 'secretarias', 'desafios', 'equipes', 'membros_equipe',
    'propostas', 'projetos', 'criterios_avaliacao', 'avaliacoes',
    'notas_avaliacao', 'etapas_projeto', 'entregas_projeto',
    'indicadores_impacto', 'memoria_institucional', 'projetos_piloto',
    'propostas_versoes', 'designacoes_avaliacao'
  ] LOOP
    FOR existing_policy IN
      SELECT schemaname, tablename, policyname
      FROM pg_policies
      WHERE schemaname = 'public' AND tablename = app_table
    LOOP
      EXECUTE format(
        'DROP POLICY IF EXISTS %I ON %I.%I',
        existing_policy.policyname,
        existing_policy.schemaname,
        existing_policy.tablename
      );
    END LOOP;
  END LOOP;
END;
$$;
