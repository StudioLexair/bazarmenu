create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists webhook_receipts(id text primary key,provider text not null,event_id text not null,payload_hash text not null,status text not null,received_at text not null,unique(provider,event_id));
create index if not exists webhooks_retention on webhook_receipts(received_at);
insert or ignore into schema_migrations values('001',datetime('now'));
