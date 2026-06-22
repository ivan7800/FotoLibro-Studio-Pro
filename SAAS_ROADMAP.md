# Roadmap SaaS — FotoLibro Studio Pro

Esta versión V15.8 está pensada para GitHub Pages: offline, sin backend y sin costes de servidor. Convertirla en SaaS no es un bug pendiente; es una evolución de producto distinta.

## Fase 1 — SaaS mínimo serio

- Login con email/Google.
- Base de datos de proyectos.
- Subida segura de imágenes a almacenamiento privado.
- Historial de versiones.
- Exportación PDF en servidor para resultados más consistentes.
- Panel de cuenta y borrado de datos.

## Fase 2 — Producto comercial

- Plantillas premium.
- Biblioteca de estilos de fotolibro.
- Compartir proyecto por enlace privado.
- Colaboración básica.
- Pasarela de pago.
- Límites por plan.

## Fase 3 — Nivel profesional

- Motor PDF server-side con sangrado, marcas de corte y perfiles de imprenta.
- Validación de color, resolución y formato final.
- Integración opcional con imprentas.
- Panel admin.
- Métricas de uso sin invadir privacidad.

## Arquitectura recomendada

- Frontend: app actual evolucionada a módulos o framework ligero.
- Backend: Node.js, Python o Supabase Edge Functions.
- Base de datos: Postgres.
- Almacenamiento: S3 compatible.
- Auth: Supabase Auth, Auth.js o Firebase Auth.
- PDF: Playwright/Chromium server-side o motor PDF dedicado.

## Decisión de producto

Mantener V15.8 como versión GitHub Pages es correcto si el objetivo es una app gratuita, instalable y sin servidor. Para monetización real, el siguiente salto debe ser SaaS con backend y exportación PDF controlada en servidor.
