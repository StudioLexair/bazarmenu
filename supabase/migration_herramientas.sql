-- =============================================================================
-- StudioLexair · Herramientas de venta y viralidad (T25: ideas 3, 5 y 6)
-- Idempotente. Ejecutar en el SQL Editor de Supabase o con la API de gestión.
--
-- 1) Sello viral: web_leads.referred_by_slug (proyecto de cliente que trajo la visita).
-- 2) Directorio verificado: consentimiento escrito y verificación en web_projects.
--    Solo se puede listar un proyecto con consentimiento Y verificación (CHECK).
--    directory_open_counts() devuelve solo totales de aperturas, nunca eventos.
-- 3) Cotizaciones con folio COT-AAAA-XXXXXX, vigencia de 7 días y precio congelado.
--    Ni el alta ni la consulta exponen datos a anon fuera de estas funciones:
--    - create_quote: valida nombre, teléfono, plan y modalidad; limita 5 por teléfono y hora.
--    - get_quote: exige folio + últimos 4 dígitos del teléfono; bloquea tras 5 fallos.
--      No devuelve nombre ni teléfono.
--    Los montos de pagos iniciales y cuotas están en quote_terms() y espejan src/data/pricing.ts.
--    El pago único toma web_plans.price_cup (lo que el admin edita).
-- =============================================================================

-- 1) Sello viral ----------------------------------------------------------------
alter table public.web_leads add column if not exists referred_by_slug text
  references public.web_projects(slug) on update cascade on delete set null;
create index if not exists web_leads_referred_idx on public.web_leads (referred_by_slug);

-- 2) Directorio verificado ------------------------------------------------------
alter table public.web_projects add column if not exists listed_in_directory boolean not null default false;
alter table public.web_projects add column if not exists directory_consent_at timestamptz;
alter table public.web_projects add column if not exists verified_at timestamptz;

alter table public.web_projects drop constraint if exists web_projects_directory_chk;
alter table public.web_projects add constraint web_projects_directory_chk check (
  listed_in_directory = false or (directory_consent_at is not null and verified_at is not null)
);

create or replace function public.directory_open_counts()
returns table(slug text, opens bigint)
language sql
stable
security definer
set search_path = public
as $$
  select p.slug, count(e.id)
  from public.web_projects p
  left join public.web_analytics_events e
    on e.project_id = p.id and e.event_type = 'viewer_open'
  where p.active and p.listed_in_directory and p.verified_at is not null
  group by p.slug;
$$;

revoke all on function public.directory_open_counts() from public;
grant execute on function public.directory_open_counts() to anon, authenticated;

-- 3) Cotizaciones con folio ----------------------------------------------------
create table if not exists public.web_quotes (
  id                 uuid primary key default gen_random_uuid(),
  folio              text not null unique check (folio ~ '^COT-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$'),
  client_name        text not null check (char_length(client_name) between 2 and 120),
  client_phone       text not null check (char_length(client_phone) between 6 and 40),
  plan_code          text not null references public.web_plans(code),
  plan_name          text not null check (char_length(plan_name) <= 80),
  payment_mode       text not null check (payment_mode in ('unico', 'cuotas')),
  cycle              text check (cycle in ('mensual', 'trimestral', 'semestral', 'anual')),
  total_cup          integer not null check (total_cup > 0),
  first_payment_cup  integer check (first_payment_cup > 0),
  periodic_cup       integer check (periodic_cup > 0),
  referred_by_slug   text references public.web_projects(slug) on update cascade on delete set null,
  failed_attempts    smallint not null default 0 check (failed_attempts >= 0),
  created_at         timestamptz not null default now(),
  expires_at         timestamptz not null,
  constraint web_quotes_mode_chk check (
    (payment_mode = 'unico' and cycle is null and first_payment_cup is null and periodic_cup is null)
    or (payment_mode = 'cuotas' and cycle is not null and first_payment_cup is not null and periodic_cup is not null)
  ),
  constraint web_quotes_text_clean_chk check (
    public.lead_text_is_clean(client_name) and public.lead_text_is_clean(client_phone)
  )
);

create index if not exists web_quotes_created_idx on public.web_quotes (created_at desc);
create index if not exists web_quotes_phone_idx on public.web_quotes (client_phone, created_at desc);

alter table public.web_quotes enable row level security;
revoke all on public.web_quotes from anon, authenticated;
grant select, update, delete on public.web_quotes to authenticated;

drop policy if exists "web_quotes: admin lee" on public.web_quotes;
create policy "web_quotes: admin lee" on public.web_quotes
  for select to authenticated using (public.is_admin());
drop policy if exists "web_quotes: admin actualiza" on public.web_quotes;
create policy "web_quotes: admin actualiza" on public.web_quotes
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "web_quotes: admin borra" on public.web_quotes;
create policy "web_quotes: admin borra" on public.web_quotes
  for delete to authenticated using (public.is_admin());

-- Pagos iniciales y cuotas (espejo de src/data/pricing.ts; el pago único sale de web_plans).
create or replace function public.quote_terms(p_plan text, p_cycle text)
returns table(first_cup integer, periodic_cup integer)
language sql
immutable
as $$
  select v.inicial,
         case p_cycle
           when 'mensual' then v.mes
           when 'trimestral' then v.trimestre
           when 'semestral' then v.semestre
           when 'anual' then v.anio
         end
  from (values
    ('basica',   12000, 1250, 3500, 6750, 13000),
    ('avanzada', 15000, 1500, 4250, 8250, 16000),
    ('bots',     18000, 1900, 5500, 10500, 20000),
    ('sistema',  22800, 2500, 7250, 14000, 27000)
  ) as v(plan, inicial, mes, trimestre, semestre, anio)
  where v.plan = p_plan;
$$;

-- Folio aleatorio sin caracteres ambiguos (sin 0, O, 1, I). Usa bytes de gen_random_uuid().
create or replace function public.quote_new_folio()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  f text;
  i integer;
  tries integer := 0;
begin
  loop
    f := 'COT-' || to_char(now() at time zone 'America/Havana', 'YYYY') || '-';
    for i in 1..6 loop
      f := f || substr(alphabet, 1 + (get_byte(uuid_send(gen_random_uuid()), 0) % 32), 1);
    end loop;
    exit when not exists (select 1 from public.web_quotes q where q.folio = f);
    tries := tries + 1;
    if tries > 10 then raise exception 'folio_no_disponible'; end if;
  end loop;
  return f;
end;
$$;

create or replace function public.create_quote(
  p_name text,
  p_phone text,
  p_plan_code text,
  p_mode text,
  p_cycle text default null,
  p_referred_by text default null
)
returns table(
  folio text,
  plan_name text,
  payment_mode text,
  cycle text,
  total_cup integer,
  first_payment_cup integer,
  periodic_cup integer,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_plan record;
  v_cycle text := null;
  v_total integer;
  v_first integer := null;
  v_per integer := null;
  v_ref text := null;
  v_folio text;
  v_recent integer;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 or not public.lead_text_is_clean(v_name) then
    raise exception 'nombre_no_valido' using errcode = '22023';
  end if;
  if v_phone !~ '^[+()0-9 -]{6,25}$' or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 6 then
    raise exception 'telefono_no_valido' using errcode = '22023';
  end if;

  select p.code, p.name, p.price_cup into v_plan
  from public.web_plans p
  where p.code = p_plan_code and p.active;
  if not found then
    raise exception 'plan_no_valido' using errcode = '22023';
  end if;

  if p_mode = 'unico' then
    v_total := v_plan.price_cup;
  elsif p_mode = 'cuotas' then
    if p_cycle not in ('mensual', 'trimestral', 'semestral', 'anual') then
      raise exception 'ciclo_no_valido' using errcode = '22023';
    end if;
    v_cycle := p_cycle;
    select t.first_cup, t.periodic_cup into v_first, v_per
    from public.quote_terms(v_plan.code, v_cycle) t;
    if v_first is null then
      raise exception 'plan_no_valido' using errcode = '22023';
    end if;
    v_total := v_first;
  else
    raise exception 'modalidad_no_valida' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.web_quotes q
  where q.client_phone = v_phone and q.created_at > now() - interval '1 hour';
  if v_recent >= 5 then
    raise exception 'demasiadas_cotizaciones' using errcode = 'P0001';
  end if;

  if p_referred_by is not null and exists (select 1 from public.web_projects w where w.slug = p_referred_by) then
    v_ref := p_referred_by;
  end if;

  v_folio := public.quote_new_folio();
  insert into public.web_quotes (
    folio, client_name, client_phone, plan_code, plan_name, payment_mode, cycle,
    total_cup, first_payment_cup, periodic_cup, referred_by_slug, expires_at
  ) values (
    v_folio, v_name, v_phone, v_plan.code, v_plan.name, p_mode, v_cycle,
    v_total, v_first, v_per, v_ref, now() + interval '7 days'
  );

  return query
    select q.folio, q.plan_name, q.payment_mode, q.cycle, q.total_cup,
           q.first_payment_cup, q.periodic_cup, q.expires_at
    from public.web_quotes q
    where q.folio = v_folio;
end;
$$;

create or replace function public.get_quote(p_folio text, p_last4 text)
returns table(
  folio text,
  plan_name text,
  payment_mode text,
  cycle text,
  total_cup integer,
  first_payment_cup integer,
  periodic_cup integer,
  expires_at timestamptz,
  expired boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_row public.web_quotes%rowtype;
  v_f text := upper(btrim(coalesce(p_folio, '')));
begin
  if v_f !~ '^COT-[0-9]{4}-[A-HJ-NP-Z2-9]{6}$' or coalesce(p_last4, '') !~ '^[0-9]{4}$' then
    return;
  end if;

  select * into v_row from public.web_quotes q where q.folio = v_f;
  if not found then
    return;
  end if;

  if v_row.failed_attempts >= 5 then
    raise exception 'cotizacion_bloqueada' using errcode = 'P0001';
  end if;

  if right(regexp_replace(v_row.client_phone, '[^0-9]', '', 'g'), 4) <> p_last4 then
    update public.web_quotes q set failed_attempts = q.failed_attempts + 1 where q.id = v_row.id;
    return;
  end if;

  update public.web_quotes q set failed_attempts = 0 where q.id = v_row.id;

  return query
    select q.folio, q.plan_name, q.payment_mode, q.cycle, q.total_cup,
           q.first_payment_cup, q.periodic_cup, q.expires_at,
           (q.expires_at < now()), q.created_at
    from public.web_quotes q
    where q.id = v_row.id;
end;
$$;

revoke all on function public.quote_new_folio() from public;
revoke all on function public.create_quote(text, text, text, text, text, text) from public;
revoke all on function public.get_quote(text, text) from public;
grant execute on function public.create_quote(text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_quote(text, text) to anon, authenticated;

-- Comprobación (solo lectura):
-- select conname, convalidated from pg_constraint where conname = 'web_projects_directory_chk';
-- select folio, plan_name, total_cup, expires_at from public.web_quotes order by created_at desc limit 5;
