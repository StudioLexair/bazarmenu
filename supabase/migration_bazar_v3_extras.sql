-- Bazar Studio Lexair v3: campos sociales, personalización visual, teléfono de llamadas, facturación y notificaciones

ALTER TABLE public.bazar_businesses
  ADD COLUMN IF NOT EXISTS calls_phone text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS phone_country text NOT NULL DEFAULT '+53',
  ADD COLUMN IF NOT EXISTS accent_color text NOT NULL DEFAULT '#0ea5e9',
  ADD COLUMN IF NOT EXISTS specialty_badge text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS socials_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS billing_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS notifications_json jsonb NOT NULL DEFAULT '{"new_order":true,"low_credit":true,"weekly_summary":false}'::jsonb;
