create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists search_documents(id text primary key,business_id text not null,title text not null,terms text not null,updated_at text not null);
create index if not exists search_business on search_documents(business_id);
insert or ignore into schema_migrations values('001',datetime('now'));
