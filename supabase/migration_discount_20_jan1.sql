-- Activa el 20 % de descuento en los cuatro planes de Studio Lexair hasta el 1 de enero de 2027 (fin del día en Cuba, UTC-5),
-- actualiza create_quote() para aplicar cualquier descuento vigente en web_plans
-- y actualiza las fichas de los proyectos activos en web_projects.

-- 1) Activar 20 % DTO hasta el 1 de enero en web_plans
UPDATE public.web_plans
SET
  discount_percent = 20,
  discount_cup = 0,
  discount_starts_at = '2026-11-16T00:00:00Z',
  discount_ends_at = '2027-01-02T04:59:59Z',
  discount_label = '20% DTO · Hasta el 1 de enero',
  updated_at = now()
WHERE code IN ('basica', 'avanzada', 'bots', 'sistema');

-- 2) Actualizar create_quote() para respetar descuentos vigentes en web_plans
CREATE OR REPLACE FUNCTION public.create_quote(
  p_name text,
  p_phone text,
  p_plan_code text,
  p_mode text,
  p_cycle text DEFAULT NULL::text,
  p_referred_by text DEFAULT NULL::text
)
RETURNS TABLE(
  folio text,
  plan_name text,
  payment_mode text,
  cycle text,
  total_cup integer,
  first_payment_cup integer,
  periodic_cup integer,
  expires_at timestamp with time zone
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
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
  v_disc_ok boolean := false;
  v_pct integer := 0;
  v_flat integer := 0;
  v_saving integer := 0;
  v_effective_cup integer := 0;
begin
  if char_length(v_name) < 2 or char_length(v_name) > 120 or not public.lead_text_is_clean(v_name) then
    raise exception 'nombre_no_valido' using errcode = '22023';
  end if;
  if v_phone !~ '^[+()0-9 -]{6,25}$' or length(regexp_replace(v_phone, '[^0-9]', '', 'g')) < 6 then
    raise exception 'telefono_no_valido' using errcode = '22023';
  end if;

  select p.code, p.name, p.price_cup, p.discount_percent, p.discount_cup, p.discount_starts_at, p.discount_ends_at
  into v_plan
  from public.web_plans p
  where p.code = p_plan_code and p.active;
  if not found then
    raise exception 'plan_no_valido' using errcode = '22023';
  end if;

  v_disc_ok := (v_plan.discount_starts_at is null or v_plan.discount_starts_at <= now())
    and (v_plan.discount_ends_at is null or v_plan.discount_ends_at > now());
  if v_disc_ok then
    v_pct := greatest(0, least(95, coalesce(v_plan.discount_percent, 0)));
    v_flat := greatest(0, coalesce(v_plan.discount_cup, 0));
    v_saving := least(
      v_plan.price_cup,
      greatest(
        case when v_pct > 0 then round((v_plan.price_cup * v_pct) / 100.0)::integer else 0 end,
        v_flat
      )
    );
    v_effective_cup := greatest(0, v_plan.price_cup - v_saving);
  else
    v_effective_cup := v_plan.price_cup;
  end if;

  if p_mode = 'unico' then
    v_total := v_effective_cup;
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
    if v_plan.price_cup > 0 and v_effective_cup < v_plan.price_cup then
      v_first := greatest(0, round((v_first * v_effective_cup)::numeric / v_plan.price_cup)::integer);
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
$function$;

-- 3) Actualizar los proyectos activos en web_projects
UPDATE public.web_projects
SET
  title = 'StockDesk',
  description = 'Sistema integral de inventario, ventas, kardex y múltiples cajas en tiempo real con Árbol Madre y Cajas. Disponible para Windows todo-en-uno offline, Android y navegador.',
  tags = ARRAY['Inventario', 'Ventas', 'Windows', 'Android', 'PWA'],
  note = 'Web comercial oficial de StockDesk v1.0.4 integrada en Studio Lexair (/stockdesk), con sincronización Madre y Cajas y BD privada.',
  updated_at = now()
WHERE slug = 'stockdesk';

UPDATE public.web_projects
SET
  title = 'CarimarShow',
  description = 'Catálogo audiovisual de películas, series y personas para explorar títulos, seguir actores y guardar tu lista sin registro. Disponible como app web, Android y Windows.',
  tags = ARRAY['PWA', 'Catálogo', 'Android', 'Windows'],
  updated_at = now()
WHERE slug = 'carimarshow';

UPDATE public.web_projects
SET
  title = 'Meñi''s Cake',
  description = 'Repostería casera por encargo en Santa Clara (por Eilin). Catálogo offline-first con Cakes de Nata, Pistacho, Cremas Velas, dulces finos, formatos de 1 a 3 pisos y Asesora Dulce.',
  tags = ARRAY['Santa Clara', 'Catálogo Offline', 'Repostería', 'Encargos'],
  note = 'Catálogo oficial offline-first de Meñi''s Cake en Santa Clara, con Asesora Dulce y pedidos por WhatsApp.',
  updated_at = now()
WHERE slug = 'menis-cake';

UPDATE public.web_projects
SET
  title = 'PequeModas-Juguetería',
  description = 'Tienda infantil en línea con buscador rápido, categorías por edad, catálogo de juguetes y ropa en CUP y USD, carrito, chat con la tienda y pedidos por WhatsApp.',
  tags = ARRAY['Catálogo CUP/USD', 'Buscador', 'Chat en vivo', 'WhatsApp'],
  note = 'Catálogo oficial de PequeModas-Juguetería con buscador instantáneo, variantes CUP/USD, chat en vivo y WhatsApp.',
  updated_at = now()
WHERE slug = 'pequemodas';
