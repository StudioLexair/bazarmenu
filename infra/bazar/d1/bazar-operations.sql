create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists operational_events(id text primary key,actor_id text,event_type text not null,business_id text,details_json text not null default '{}',created_at text not null);
create index if not exists operations_retention on operational_events(created_at);
insert or ignore into schema_migrations values('001',datetime('now'));
