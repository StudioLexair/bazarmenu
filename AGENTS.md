# Guía de Bazarmenu

Este repositorio contiene únicamente la aplicación Bazarmenu y su infraestructura.

- URL principal: https://bazarmenu.pages.dev. No-IP: https://bazarmenu.ddns.net.
- Ejecutar pruebas y compilaciones mediante `.github/workflows/bazar-tests.yml` en GitHub Actions. Revisar la conclusión remota antes de dar un cambio por aprobado.
- Todos los comandos npm (`dev`, `build`, `build:bazar`, `preview`, `test`) pertenecen a Bazar; no añadir aplicaciones ni dependencias de otros productos.
- Preservar categorías, productos, pedidos, billeteras, fotos, agente y administración. No modificar saldos ni reiniciar datos para probar.
- La suite Bazar completa debe pasar. Los jobs de navegador prueban el build nuevo en el runner y ambos dominios públicos con Chromium y Firefox, sin registrar usuarios ni modificar saldos.
- El repositorio es público. Nunca subir tokens, contraseñas, sesiones, claves de servicio ni copias de datos. Las variables VITE solo pueden contener configuración pública.
- El despliegue es explícito mediante `scripts/deploy-bazar.mjs`; no añadir despliegue automático a jobs de pull requests.
- No llenar el workspace con builds, capturas ni logs antiguos. Conservar resultados temporales en artefactos de Actions durante 7 días.
- Esquemas canónicos en `infra/bazar/`. Las migraciones históricas `supabase/migration_bazar_*.sql` son referencia y no se deben reaplicar en producción.
