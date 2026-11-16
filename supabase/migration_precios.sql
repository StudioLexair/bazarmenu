-- =============================================================================
-- StudioLexair · Precios oficiales (pago único)
-- ESTADO: aplicado en producción (unificado con BD viva: 36.000 / 45.000 / 54.000 / 68.500 CUP).
-- Idempotente. Los pagos iniciales y las cuotas viven en src/data/pricing.ts.
-- =============================================================================

update public.web_plans set price_cup = 36000, badge = null where code = 'basica';
update public.web_plans set price_cup = 45000, badge = 'Más popular' where code = 'avanzada';
update public.web_plans set price_cup = 54000, badge = null where code = 'bots';
update public.web_plans set price_cup = 68500, badge = null where code = 'sistema';

-- Comprobación (solo lectura):
-- select code, price_cup, badge from public.web_plans order by position;
