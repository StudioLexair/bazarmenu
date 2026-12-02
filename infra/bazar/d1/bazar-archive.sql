create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists archive_records(id text primary key,record_type text not null,business_id text,payload_json text not null,archived_at text not null,expires_at text not null);
create index if not exists archive_retention on archive_records(expires_at);
insert or ignore into schema_migrations values('001',datetime('now'));
