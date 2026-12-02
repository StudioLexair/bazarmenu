create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists directory_entries(business_id text primary key,slug text not null unique,name text not null,categories_json text not null default '[]',updated_at text not null,expires_at text not null);
create index if not exists directory_expiry on directory_entries(expires_at);
insert or ignore into schema_migrations values('001',datetime('now'));
