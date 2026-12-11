-- Read-only consistency check. It does not modify or delete Supabase Auth users.
SELECT
  (SELECT count(*) FROM auth.users) AS auth_user_count,
  (SELECT count(*) FROM public.usuarios) AS application_user_count,
  (SELECT count(*)
   FROM auth.users AS auth_user
   LEFT JOIN public.usuarios AS app_user ON app_user.id = auth_user.id
   WHERE app_user.id IS NULL) AS auth_without_application_profile,
  (SELECT count(*)
   FROM public.usuarios AS app_user
   LEFT JOIN auth.users AS auth_user ON auth_user.id = app_user.id
   WHERE auth_user.id IS NULL) AS application_profile_without_auth;

-- Review these UUIDs administratively; do not delete identities automatically.
SELECT auth_user.id AS auth_identity_without_application_profile
FROM auth.users AS auth_user
LEFT JOIN public.usuarios AS app_user ON app_user.id = auth_user.id
WHERE app_user.id IS NULL
ORDER BY auth_user.id;

