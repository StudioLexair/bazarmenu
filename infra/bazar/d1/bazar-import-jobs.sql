create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists import_jobs(id text primary key,business_id text not null,owner_id text not null,status text not null,progress integer not null default 0,result_ref text,created_at text not null,updated_at text not null);
create index if not exists imports_business on import_jobs(business_id,created_at);
insert or ignore into schema_migrations values('001',datetime('now'));
