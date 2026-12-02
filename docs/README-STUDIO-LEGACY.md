# Studio Lexair · Sitio oficial

Sitio comercial de **Studio Lexair** (*Desarrollo digital a tu medida*): páginas web, aplicaciones y sistemas a medida.
Hecho con React, Vite y TypeScript, con PWA instalable y estado sin conexión básico.

## Requisitos

- Node.js 20.19 o superior
- npm 10 o superior

## Instalación y desarrollo

```bash
npm ci          # instala exactamente las versiones del archivo de bloqueo
npm run dev     # servidor de desarrollo en http://localhost:5173
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Desarrollo local |
| `npm run typecheck` | Comprobación de TypeScript en modo estricto |
| `npm test` | Pruebas con Vitest y Testing Library |
| `npm run build` | Comprobación de tipos y compilación de producción en `dist/` |
| `npm run preview` | Sirve `dist/` para revisarlo antes de publicar |

## Estructura

```
public/            Recursos estáticos: manifest, service worker, iconos, robots, sitemap
src/
  content.ts       Contenido comercial (servicios, planes, condiciones, FAQ, portafolio)
  App.tsx          Rutas y límite de errores
  Pages.tsx        Páginas
  components/      Cabecera/pie, acordeón, formulario de contacto, iconos, estado PWA
  pwa.ts           Registro del service worker y actualización controlada
  styles.css       Sistema de diseño (variables CSS, componentes, adaptación)
  test/            Configuración de pruebas
```

## Contenido pendiente de verificación

El contenido comercial se tomó de la **Guía Visual de Studio Lexair**. El archivo
`documentacion studiolexair.zip` no estaba disponible durante la construcción, por lo que
los precios, condiciones y datos de contacto deben contrastarse con la documentación oficial antes de publicar.

- Logotipo: se usa un recorte de la guía visual de baja resolución. Sustitúyelo por el logotipo original en alta resolución.
- Política de privacidad y condiciones: texto preliminar pendiente de revisión legal.

## Formulario de contacto

El formulario **no envía datos a un servidor**. Valida los campos y prepara un mensaje que se abre en WhatsApp.
Si se necesita un envío real (correo o base de datos), hay que añadir un servicio autorizado.

## PWA

- Manifest en `public/manifest.webmanifest`.
- Service worker en `public/sw.js`, activo solo en producción.
- Caché prudente: la cáscara pública, los recursos con hash y los iconos. Nunca se cachean datos privados ni peticiones de otros orígenes.
- Actualización controlada: la nueva versión se aplica cuando el usuario pulsa «Actualizar».
- Una PWA no es una APK nativa.

## Variables de entorno

Este proyecto no requiere variables secretas. Ver `.env.example`. Nunca subas archivos `.env` ni tokens al repositorio.

## Despliegue en Vercel

`vercel.json` define el framework Vite, el comando de compilación, el directorio de salida, las reglas de reescritura para la navegación de la SPA y las cabeceras de seguridad (CSP, `X-Frame-Options`, etc.).
