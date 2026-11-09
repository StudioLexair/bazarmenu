-- Ampliación de web_leads: nuevas fuentes (contacto y formulario) y mensajes de hasta 4000 caracteres.
alter table public.web_leads drop constraint if exists web_leads_source_check;
alter table public.web_leads add constraint web_leads_source_check
  check (source in ('plan', 'configurador', 'repositorio', 'contacto', 'formulario'));
alter table public.web_leads drop constraint if exists web_leads_message_check;
alter table public.web_leads add constraint web_leads_message_check check (char_length(message) <= 4000);
