create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists notification_jobs(id text primary key,business_id text not null,idempotency_key text not null unique,payload_json text not null,status text not null default 'pending',attempts integer not null default 0,available_at text not null,created_at text not null);
create index if not exists notification_pending on notification_jobs(status,available_at);
insert or ignore into schema_migrations values('001',datetime('now'));
