# Operaciones de Bazarmenu

La documentación vigente está en [docs/BAZAR-DEPLOYMENT.md](docs/BAZAR-DEPLOYMENT.md).

- Sitio principal: https://bazarmenu.pages.dev.
- No-IP activo: https://bazarmenu.ddns.net.
- Código y workflow públicos: https://github.com/StudioLexair/bazarmenu.
- Compilación: `npm run build` o `npm run build:bazar`, ambas producen solo Bazar.
- Verificaciones mediante GitHub Actions; no acumular artefactos locales.
- Esquemas actuales en `infra/bazar/`; no reaplicar las migraciones históricas `migration_bazar_*` sin revisión, especialmente las que asignaban bonos/saldos.
- No ejecutar escrituras financieras reales para verificar una limpieza de código.
- Imágenes: optimización local asíncrona y almacenamiento actual como data URL. No existe aún migración Storage/CDN ni R2 activo. No recomprimir registros existentes masivamente.
- API externa del agente: configuración privada, propietario/RLS y proxy autenticado. No publicar claves en productos ni en el cliente.
