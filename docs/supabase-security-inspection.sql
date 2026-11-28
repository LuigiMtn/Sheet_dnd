-- Inspeção SOMENTE DE LEITURA para executar no SQL Editor do projeto Supabase correto.
-- Não consultar linhas de campanhas/personagens nem dados de usuários.
-- Algumas consultas podem exigir role administrativa para visão completa.
-- A consulta de definição de função retorna código SQL: revise localmente e remova
-- literais sensíveis antes de compartilhar qualquer resultado.

-- 1. Relações relevantes, tipo e estado de RLS/ FORCE RLS.
SELECT n.nspname AS schema_name,
       c.relname AS relation_name,
       c.relkind AS relation_kind,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS force_rls,
       pg_catalog.pg_get_userbyid(c.relowner) AS owner
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('campaigns', 'campaign_members', 'characters')
ORDER BY c.relname;

-- 2. Colunas e tipos (não retorna dados das tabelas).
SELECT table_schema, table_name, ordinal_position, column_name,
       data_type, udt_name, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('campaigns', 'campaign_members', 'characters')
ORDER BY table_name, ordinal_position;

-- 3. Chaves primárias/estrangeiras, UNIQUE e CHECK.
SELECT ns.nspname AS schema_name,
       tbl.relname AS table_name,
       con.conname AS constraint_name,
       con.contype AS constraint_type,
       pg_catalog.pg_get_constraintdef(con.oid, true) AS definition
FROM pg_catalog.pg_constraint AS con
JOIN pg_catalog.pg_class AS tbl ON tbl.oid = con.conrelid
JOIN pg_catalog.pg_namespace AS ns ON ns.oid = tbl.relnamespace
WHERE ns.nspname = 'public'
  AND tbl.relname IN ('campaigns', 'campaign_members', 'characters')
ORDER BY tbl.relname, con.contype, con.conname;

-- 4. Policies instaladas e expressões de linha.
SELECT schemaname, tablename, policyname, permissive, roles, cmd,
       qual AS using_expression,
       with_check AS with_check_expression
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('campaigns', 'campaign_members', 'characters')
ORDER BY tablename, policyname;

-- 5. Grants efetivos de tabela/visão, incluindo ACL padrão quando ACL é NULL.
-- Requer acesso de catálogo suficiente; compare com information_schema abaixo.
SELECT n.nspname AS schema_name,
       c.relname AS relation_name,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE grantee.rolname END AS grantee,
       acl.privilege_type,
       acl.is_grantable
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))
) AS acl
LEFT JOIN pg_catalog.pg_roles AS grantee ON grantee.oid = acl.grantee
WHERE n.nspname = 'public'
  AND c.relname IN ('campaigns', 'campaign_members', 'characters')
ORDER BY c.relname, grantee, acl.privilege_type;

-- 6. Grants reportados pelo information_schema (visão dependente do papel atual).
SELECT grantee, table_schema, table_name, privilege_type, is_grantable
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('campaigns', 'campaign_members', 'characters')
ORDER BY table_name, grantee, privilege_type;

-- 7. Schemas, visibilidade e USAGE para papéis comuns do Supabase.
SELECT n.nspname AS schema_name,
       pg_catalog.has_schema_privilege('anon', n.oid, 'USAGE') AS anon_usage,
       pg_catalog.has_schema_privilege('authenticated', n.oid, 'USAGE') AS authenticated_usage,
       pg_catalog.has_schema_privilege('service_role', n.oid, 'USAGE') AS service_role_usage
FROM pg_catalog.pg_namespace AS n
WHERE n.nspname NOT LIKE 'pg_%'
  AND n.nspname <> 'information_schema'
ORDER BY n.nspname;

-- 8. Metadados das RPCs, SECURITY DEFINER/INVOKER, search_path e definição.
-- Revisar o texto da definição em ambiente privado antes de compartilhar.
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       pg_catalog.pg_get_function_result(p.oid) AS return_type,
       pg_catalog.pg_get_userbyid(p.proowner) AS owner,
       CASE WHEN p.prosecdef THEN 'SECURITY DEFINER' ELSE 'SECURITY INVOKER' END AS security_mode,
       p.proconfig AS function_settings,
       l.lanname AS language,
       pg_catalog.pg_get_functiondef(p.oid) AS definition
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
WHERE n.nspname = 'public'
  AND p.proname IN ('create_campaign', 'join_campaign')
ORDER BY p.proname, identity_arguments;

-- 9. Grants EXECUTE das RPCs.
SELECT routine_schema, routine_name, specific_name,
       grantee, privilege_type, is_grantable
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
  AND routine_name IN ('create_campaign', 'join_campaign')
ORDER BY routine_name, grantee, privilege_type;

-- ACLs de função, incluindo ACL padrão caso proacl seja NULL.
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE grantee.rolname END AS grantee,
       acl.privilege_type,
       acl.is_grantable
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
) AS acl
LEFT JOIN pg_catalog.pg_roles AS grantee ON grantee.oid = acl.grantee
WHERE n.nspname = 'public'
  AND p.proname IN ('create_campaign', 'join_campaign')
ORDER BY p.proname, identity_arguments, grantee;

-- 10. Defaults de grants para objetos futuros no schema public.
SELECT pg_catalog.pg_get_userbyid(d.defaclrole) AS object_owner,
       n.nspname AS schema_name,
       d.defaclobjtype AS object_type,
       CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
            ELSE grantee.rolname END AS grantee,
       acl.privilege_type,
       acl.is_grantable
FROM pg_catalog.pg_default_acl AS d
LEFT JOIN pg_catalog.pg_namespace AS n ON n.oid = d.defaclnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(d.defaclacl) AS acl
LEFT JOIN pg_catalog.pg_roles AS grantee ON grantee.oid = acl.grantee
WHERE n.nspname = 'public'
ORDER BY object_owner, object_type, grantee, acl.privilege_type;
