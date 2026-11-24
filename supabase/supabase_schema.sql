-- ============================================================================
-- Studio Lexair · Repositorio web en vivo (tablas web_*)
-- Proyecto Supabase: ywrspyrplgwxkwdboaiz (Studio Lexair)
-- Idempotente: se puede ejecutar varias veces. No modifica las tablas del CRM
-- (projects, leads, clients, profiles...). Usa is_admin() ya existente.
-- ============================================================================

-- 1) PROYECTOS DEL REPOSITORIO ------------------------------------------------
create table if not exists public.web_projects (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  title        text not null check (char_length(title) between 2 and 80),
  description  text not null default '' check (char_length(description) <= 400),
  project_url  text not null check (project_url ~ '^https://'),
  image_url    text,
  category     text not null check (category in (
                 'Web Básica', 'Catálogo Avanzado', 'Web + Bot',
                 'Sistema BD / PWA', 'Herramienta Digital')),
  tags         text[] not null default '{}',
  note         text check (char_length(note) <= 300),
  embeddable   boolean not null default true,   -- false: el sitio no permite iframes
  featured     boolean not null default false,
  active       boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists web_projects_updated_at on public.web_projects;
create trigger web_projects_updated_at before update on public.web_projects
  for each row execute function public.set_updated_at();

-- 2) PLANES (precios editables en vivo) ---------------------------------------
create table if not exists public.web_plans (
  code        text primary key check (code in ('basica', 'avanzada', 'bots', 'sistema')),
  position    smallint not null unique,
  name        text not null,
  subtitle    text not null,
  price_cup   integer not null check (price_cup >= 0),
  badge       text,
  points      text[] not null default '{}' check (cardinality(points) <= 3),
  active      boolean not null default true,
  updated_at  timestamptz not null default now()
);

drop trigger if exists web_plans_updated_at on public.web_plans;
create trigger web_plans_updated_at before update on public.web_plans
  for each row execute function public.set_updated_at();

-- 3) PROSPECTOS (planes y configurador de apps a medida) ----------------------
create table if not exists public.web_leads (
  id          uuid primary key default gen_random_uuid(),
  name        text check (char_length(name) <= 120),
  phone       text check (char_length(phone) <= 40),
  email       text check (char_length(email) <= 160),
  business    text check (char_length(business) <= 120),
  source      text not null check (source in ('plan', 'configurador', 'repositorio', 'contacto', 'formulario')),
  plan_code   text references public.web_plans(code),
  modules     text[] not null default '{}' check (cardinality(modules) <= 10),
  message     text check (char_length(message) <= 4000),
  status      text not null default 'nuevo' check (status in ('nuevo', 'contactado', 'cerrado')),
  created_at  timestamptz not null default now()
);

create index if not exists web_leads_created_idx on public.web_leads (created_at desc);
create index if not exists web_projects_order_idx on public.web_projects (active, sort_order);

-- 4) SEGURIDAD (RLS) ----------------------------------------------------------
alter table public.web_projects enable row level security;
alter table public.web_plans    enable row level security;
alter table public.web_leads    enable row level security;

-- Quitar permisos amplios que Supabase da por defecto y conceder solo lo necesario.
revoke all on public.web_projects, public.web_plans, public.web_leads from anon, authenticated;
grant select on public.web_projects, public.web_plans to anon, authenticated;
grant insert, update, delete on public.web_projects, public.web_plans to authenticated;
grant insert on public.web_leads to anon, authenticated;
grant select, update, delete on public.web_leads to authenticated;

drop policy if exists "web_projects: lectura publica activos" on public.web_projects;
create policy "web_projects: lectura publica activos" on public.web_projects
  for select to anon, authenticated using (active = true);
drop policy if exists "web_projects: admin todo" on public.web_projects;
create policy "web_projects: admin todo" on public.web_projects
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "web_plans: lectura publica activos" on public.web_plans;
create policy "web_plans: lectura publica activos" on public.web_plans
  for select to anon, authenticated using (active = true);
drop policy if exists "web_plans: admin todo" on public.web_plans;
create policy "web_plans: admin todo" on public.web_plans
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "web_leads: alta publica" on public.web_leads;
create policy "web_leads: alta publica" on public.web_leads
  for insert to anon, authenticated with check (status = 'nuevo');
drop policy if exists "web_leads: admin lee" on public.web_leads;
create policy "web_leads: admin lee" on public.web_leads
  for select to authenticated using (public.is_admin());
drop policy if exists "web_leads: admin actualiza" on public.web_leads;
create policy "web_leads: admin actualiza" on public.web_leads
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "web_leads: admin borra" on public.web_leads;
create policy "web_leads: admin borra" on public.web_leads
  for delete to authenticated using (public.is_admin());

-- 5) DATOS INICIALES (proyectos actuales del sitio y planes del brief) --------
-- on conflict do nothing: no sobrescribe cambios hechos desde /admin.
insert into public.web_plans (code, position, name, subtitle, price_cup, badge, points) values
  ('basica',   1, 'Web Básica',                              'Presencia profesional en Internet.',              36000, null,
     array['Diseño único personalizado', 'Presentación visual', 'Contacto directo']),
  ('avanzada', 2, 'Web Avanzada',                            'Catálogo dinámico e interactivo.',                45000, 'Más popular',
     array['Catálogo con identidad propia', 'Animaciones y pedidos directos', 'Pensada para vender']),
  ('bots',     3, 'Web con Bots',                            'Atención al cliente automatizada 24/7.',          54000, null,
     array['Diseño exclusivo', 'Asistente inteligente 24/7', 'Atención y ventas automatizadas']),
  ('sistema',  4, 'Web + Sistema de Gestión y Base de Datos','Control y administración total de tu negocio.',   68500, null,
     array['Web o PWA completa', 'Panel de administración privado', 'Base de datos propia en vivo'])
on conflict (code) do nothing;

insert into public.web_projects
  (slug, title, description, project_url, image_url, category, tags, note, embeddable, featured, sort_order) values
  ('yole-shop', 'Yole Shop · Tienda Online para Cuba',
   'Tienda online para Cuba con más de 260 productos: calzado urbano, moda Shein y accesorios en CUP y USD, buscador inteligente, favoritos, carrito y pedidos directos por WhatsApp.',
   'https://yoleshop.ddns.net/', '/portfolio/yoleshop-desktop.webp',
   'Catálogo Avanzado', array['Tienda Online para Cuba', 'CUP / USD', 'Buscador Inteligente', 'WhatsApp'],
   'Tienda online para Cuba (Santa Clara) desarrollada por Studio Lexair, con catálogo optimizado en WebP, buscador inteligente, panel administrativo, anuncios integrados y modo offline PWA.', true, true, 0),
  ('stock-desk', 'Stock Desk',
   'Inventario, ventas, caja, compras y reportes en un mismo lugar. Funciona en el equipo de tu negocio.',
   'https://stockdesk-lexair.vercel.app/', '/portfolio/stockdesk-desktop.webp',
   'Sistema BD / PWA', array['Inventario', 'Ventas', 'Base de Datos'],
   'Página oficial del producto. Los planes están en preparación.', false, true, 1),
  ('pequemodas', 'PequeModas-Juguetería',
   'Tienda infantil en línea con catálogo de juguetes, ropa y accesorios en CUP y USD, variantes claras, chat en vivo y pedidos directos por WhatsApp.',
   'https://pequemodas.vercel.app/', '/portfolio/pequemodas-desktop.webp',
   'Catálogo Avanzado', array['Catálogo', 'Chat en vivo', 'Pedidos por WhatsApp', 'PWA'],
   'Página oficial del proyecto, con variantes en CUP y USD, chat en vivo y pedidos por WhatsApp.', true, true, 2),
  ('menis-cake', 'Meñi''s Cake',
   'Repostería artesanal en La Habana con catálogo oficial de cakes: sabores, formatos de 1 a 3 pisos y encargos personalizados.',
   'https://menis-cake.vercel.app/', '/portfolio/menis-cake-desktop.webp',
   'Catálogo Avanzado', array['Catálogo', 'Encargos', 'Domicilio'],
   'Página oficial del proyecto, con la carta de sabores y el armado de cakes a medida.', true, false, 3),
  ('carimarshow', 'CarimarShow',
   'Catálogo informativo de películas, series y personas para descubrir títulos y guardar tu lista. Disponible como aplicación web, Android y Windows.',
   'https://carimarshow.vercel.app/', '/portfolio/carimarshow-desktop.webp',
   'Catálogo Avanzado', array['PWA', 'Catálogo', 'Android', 'Windows'],
   'Presentado como referencia externa. La relación de autoría no está confirmada en este sitio.', true, true, 4),
  ('avs', 'AVS · Segundo Espacio en Android',
   'Aplicación para usar dos cuentas de tus apps favoritas en el mismo teléfono, separar trabajo y vida personal y proteger tus espacios privados con huella digital.',
   'https://studiolexair.ddns.net/avs/', '/portfolio/avs-desktop.webp',
   'Herramienta Digital', array['Android', 'Dos cuentas', 'Privacidad', 'Gratis'],
   'Página oficial de AVS por Studio Lexair, con descarga directa y gratuita para Android.', true, true, 5),
  ('lexairdownload', 'Lexair Download',
   'Plataforma modular para Windows en desarrollo orientada a trabajar con enlaces y descargar vídeo o audio autorizado desde fuentes compatibles.',
   'https://studiolexair.ddns.net/lexairdownload/', '/portfolio/lexairdownload-desktop.webp',
   'Herramienta Digital', array['Windows', 'Vídeo', 'Audio', 'En desarrollo'],
   'Página oficial del proyecto por Studio Lexair. La aplicación para Windows y la extensión están en desarrollo.', true, true, 6),
  ('lexiai', 'LexiAI',
   'Asistente de IA para Android que funciona en el teléfono: los modelos se ejecutan localmente, sin cuentas ni nube.',
   'https://lexiai-web-studio.vercel.app/', '/portfolio/lexiai-desktop.webp',
   'Web + Bot', array['IA local', 'Android', 'Sin nube'],
   'Página oficial del proyecto, con la descarga para Android.', true, true, 7),
  ('cataloga', 'Cataloga',
   'Catálogos digitales interactivos para mostrar tus productos, recibir pedidos por WhatsApp y ver cuántas personas los visitan.',
   'https://getcataloga.vercel.app/', '/portfolio/cataloga-desktop.webp',
   'Catálogo Avanzado', array['Pedidos por WhatsApp', 'QR', 'Estadísticas'],
   'Página oficial del proyecto, con catálogo de referencia y planes.', true, true, 8),
  ('forgeapk', 'ForgeAPK',
   'Convierte proyectos Flutter, web, React o Vue en un APK o AAB de Android desde Windows, sin usar la línea de comandos.',
   'https://forgeapk.vercel.app/', '/portfolio/forgeapk-desktop.webp',
   'Herramienta Digital', array['Windows', 'Android', 'Código abierto'],
   'Página oficial del proyecto, con la descarga para Windows.', false, false, 9)
on conflict (slug) do nothing;
