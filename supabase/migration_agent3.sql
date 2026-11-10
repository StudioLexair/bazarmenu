-- Filtro del grupo con aprendizaje (bloque 2, fase de moderación v2).
-- Solo guarda recuentos por palabra y el resultado de cada caso confirmado por el propietario.
-- No guarda el texto de los mensajes: la vista previa solo viaja en el aviso privado al propietario.

create table if not exists public.web_moderation_tokens (
  token       text primary key check (token ~ '^[a-z]{3,30}$'),
  off         integer not null default 0 check (off >= 0),
  ok          integer not null default 0 check (ok >= 0),
  updated_at  timestamptz not null default now()
);

create table if not exists public.web_moderation_cases (
  id          uuid primary key default gen_random_uuid(),
  chat_id     bigint not null,
  user_id     bigint not null,
  reason      text not null,
  score       numeric not null,
  tokens      text[] not null default '{}',
  matched     text[] not null default '{}',
  label       text check (label in ('ofensa', 'valido')),
  created_at  timestamptz not null default now()
);
create index if not exists web_moderation_cases_created_idx on public.web_moderation_cases (created_at desc);

alter table public.web_moderation_tokens enable row level security;
alter table public.web_moderation_cases enable row level security;
revoke all on public.web_moderation_tokens from anon, authenticated;
revoke all on public.web_moderation_cases from anon, authenticated;

-- Registra un caso confirmado: suma a «ofensa» o a «válido» para cada palabra del mensaje.
create or replace function public.moderation_learn(p_tokens text[], p_offensive boolean)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  t text;
  n integer := 0;
begin
  foreach t in array coalesce(p_tokens, '{}') loop
    if t ~ '^[a-z]{3,30}$' then
      insert into public.web_moderation_tokens (token, off, ok)
      values (t, case when p_offensive then 1 else 0 end, case when p_offensive then 0 else 1 end)
      on conflict (token) do update set
        off = public.web_moderation_tokens.off + excluded.off,
        ok = public.web_moderation_tokens.ok + excluded.ok,
        updated_at = now();
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

revoke all on function public.moderation_learn(text[], boolean) from public, anon, authenticated;
