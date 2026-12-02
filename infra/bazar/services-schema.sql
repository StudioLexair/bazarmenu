-- Bazar Official Services. One canonical identity in core; no duplicated user passwords here.
begin;
create table if not exists public.bazar_onboarding_events (
 id uuid primary key default gen_random_uuid(), business_id uuid, owner_id uuid,
 event_type text not null default 'merchant_registered', payload jsonb not null default '{}',
 created_at timestamptz not null default now()
);
create index if not exists bazar_onboarding_owner_idx on public.bazar_onboarding_events(owner_id,created_at desc);
create table if not exists public.bazar_support_tickets (
 id uuid primary key default gen_random_uuid(), business_id uuid not null, owner_id uuid not null,
 subject text not null check(length(subject) between 3 and 160),
 status text not null default 'open' check(status in ('open','waiting','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists bazar_support_owner_idx on public.bazar_support_tickets(owner_id,created_at desc);
create table if not exists public.bazar_support_messages (
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.bazar_support_tickets(id) on delete cascade,
 author_id uuid not null, body text not null check(length(body) between 1 and 5000),
 created_at timestamptz not null default now()
);
create index if not exists bazar_support_message_ticket_idx on public.bazar_support_messages(ticket_id,created_at);
create table if not exists public.bazar_knowledge_articles (
 id uuid primary key default gen_random_uuid(), slug text not null unique,
 title text not null, body text not null default '', published boolean not null default false,
 updated_at timestamptz not null default now()
);
create table if not exists public.bazar_infrastructure_events (
 id uuid primary key default gen_random_uuid(), event_type text not null, details jsonb not null default '{}',
 created_at timestamptz not null default now()
);
alter table public.bazar_onboarding_events enable row level security;
alter table public.bazar_support_tickets enable row level security;
alter table public.bazar_support_messages enable row level security;
alter table public.bazar_knowledge_articles enable row level security;
alter table public.bazar_infrastructure_events enable row level security;
revoke all on public.bazar_onboarding_events,public.bazar_support_tickets,public.bazar_support_messages,public.bazar_knowledge_articles,public.bazar_infrastructure_events from public,anon,authenticated;
grant all on public.bazar_onboarding_events,public.bazar_support_tickets,public.bazar_support_messages,public.bazar_knowledge_articles,public.bazar_infrastructure_events to service_role;
-- Service API creates a ticket + its first message atomically in this database.
create or replace function public.bazar_create_support_ticket(p_owner uuid,p_business uuid,p_subject text,p_body text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_id uuid;
begin
 insert into public.bazar_support_tickets(owner_id,business_id,subject) values(p_owner,p_business,p_subject) returning id into v_id;
 insert into public.bazar_support_messages(ticket_id,author_id,body) values(v_id,p_owner,p_body);
 return v_id;
end;$$;
revoke all on function public.bazar_create_support_ticket(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.bazar_create_support_ticket(uuid,uuid,text,text) to service_role;
commit;
