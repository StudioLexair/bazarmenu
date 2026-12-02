-- ONLY for the disposable PostgreSQL CI database. No Supabase project connection.
do $$ begin if current_database() <> 'bazar_security_ci' then raise exception 'Disposable CI database required'; end if; end $$;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
-- Subset of the real Supabase auth.users columns used by the Bazar functions.
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
  created_at timestamptz not null default now(), raw_user_meta_data jsonb not null default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
grant usage on schema auth,public to anon,authenticated,service_role;
-- These GUCs emulate verified JWT claims, not a replacement for JWT verification.
