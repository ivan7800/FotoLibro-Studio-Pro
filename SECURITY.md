# Seguridad

FotoLibro Studio V15.8 Final GitHub es una aplicación local/offline para navegador.

## Principios

- No hay backend.
- No hay login.
- No hay subida de fotos.
- No hay analítica.
- No hay CDN ni dependencias externas.
- Las fotos y proyectos se guardan en el navegador en el almacenamiento local del navegador.

## Medidas incluidas

- Content Security Policy en `index.html`.
- Service Worker limitado a recursos del mismo origen.
- Cache del service worker versionada para evitar servir builds antiguos.
- Importación JSON normalizada y limitada.
- Validación de tipos de imagen permitidos también en drag & drop.
- Optimización local antes de guardar imágenes.
- Protección de atajos globales cuando el usuario escribe en formularios.
- Sin URLs externas ni recursos remotos.

## Datos sensibles

Aunque la app no sube datos a internet, los fotolibros pueden contener imágenes personales. Se recomienda:

- Exportar JSON solo en dispositivos de confianza.
- No compartir proyectos con fotos privadas sin revisar el contenido.
- Borrar datos del navegador si se usa en un ordenador ajeno.

## Límites

GitHub Pages sirve la app como sitio estático. La seguridad de cuenta, permisos privados, usuarios, backups cloud y colaboración requerirían una versión SaaS con backend propio.
