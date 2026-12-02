create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists agent_sessions(id text primary key,business_id text not null,owner_id text not null,summary text not null,created_at text not null,expires_at text not null);
create index if not exists agent_tenant on agent_sessions(business_id,created_at);
create index if not exists agent_retention on agent_sessions(expires_at);
insert or ignore into schema_migrations values('001',datetime('now'));
