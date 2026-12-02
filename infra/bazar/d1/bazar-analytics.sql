create table if not exists schema_migrations(version text primary key,applied_at text not null);
create table if not exists daily_counts(business_id text not null,day text not null,metric text not null,count integer not null default 0,primary key(business_id,day,metric));
create index if not exists analytics_retention on daily_counts(day);
insert or ignore into schema_migrations values('001',datetime('now'));
