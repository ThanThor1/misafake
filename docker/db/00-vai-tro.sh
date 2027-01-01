#!/bin/sh
# Tạo các vai trò giống Supabase. Chỉ chạy một lần khi database còn trống.
set -e
psql -v ON_ERROR_STOP=1 -U postgres -d "$POSTGRES_DB" -v mk="$POSTGRES_PASSWORD" <<'SQL'
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password :'mk';
grant anon, authenticated, service_role to authenticator;

create role supabase_auth_admin login noinherit createrole password :'mk';
create schema auth authorization supabase_auth_admin;
grant create on database sogon to supabase_auth_admin;
alter role supabase_auth_admin set search_path = auth;

revoke create on schema public from public;
grant usage on schema public to anon, authenticated, service_role;
create schema extensions;
create extension pgcrypto with schema extensions;
SQL
