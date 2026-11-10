-- =============================================================================
-- StudioLexair · Precios oficiales (pago único) — fase 2 de promts.txt
-- ESTADO: escrito, NO aplicado. Aplicar solo con autorización explícita.
-- Idempotente. Los pagos iniciales y las cuotas viven en src/data/pricing.ts.
-- =============================================================================

update public.web_plans set price_cup = 36000 where code = 'basica';
update public.web_plans set price_cup = 44000 where code = 'avanzada';
update public.web_plans set price_cup = 56000 where code = 'bots';
update public.web_plans set price_cup = 68000 where code = 'sistema';

-- Comprobación (solo lectura):
-- select code, price_cup from public.web_plans order by position;
