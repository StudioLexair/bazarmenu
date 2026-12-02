create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists export_jobs(id text primary key,business_id text not null,owner_id text not null,status text not null,object_key text,created_at text not null,expires_at text not null);
create index if not exists exports_retention on export_jobs(expires_at);
insert or ignore into schema_migrations values('001',datetime('now'));
