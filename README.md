# FotoLibro Studio — Editorial Premium Edition

Editor offline de fotolibros para navegador, con una interfaz más editorial, presets visuales premium, carga de fotos por drag & drop, guardado local, revisión de imprenta y publicación directa en GitHub Pages.

## Características principales

- Interfaz pública limpia: sin nombres internos de versión ni jerga técnica visible.
- Rediseño desktop más premium: paneles mate, fondo editorial, menos neón y menos sensación de dashboard técnico.
- Presets editoriales recomendados visibles primero: Editorial, Museo, Boda, Galería, Ébano y Archivo.
- Estilos secundarios plegados bajo “Más estilos” para no llenar la pantalla de botones.
- Cada preset cambia página, ambiente, acentos, tarjetas del selector, sombras y textura visual.
- Carga múltiple de fotos mediante botón o arrastrando archivos directamente a la zona de carga.
- Drop directo sobre una página: al soltar imágenes se importan y se colocan en el lienzo.
- En móvil/tablet, tocar una miniatura añade la foto a la página seleccionada.
- Guardado automático con guardado local robusto y fallback seguro.
- Plantillas de maquetación: portada, dos fotos, héroe, cuadrícula, foto completa y revista.
- Mover, redimensionar, rotar, zoom, orden de capas, deshacer y rehacer.
- Automaquetado automático.
- Revisión de imprenta/revisión de imprenta antes de exportar a PDF.
- Detección de fotos sin usar, baja resolución, exceso de peso y capas cerca del borde.
- Exportación/importación JSON.
- Exportación HTML final con estilos conservados.
- PWA básica compatible con GitHub Pages.
- Sin backend, sin CDN, sin dependencias externas y sin subida de imágenes a servidores.

## Uso rápido

1. Abre `index.html` en el navegador o publícalo en GitHub Pages.
2. Arrastra fotos a la zona **Arrastra tus fotos aquí** o pulsa para elegir archivos.
3. Pulsa `Automaquetar`, arrastra miniaturas a una página o toca una miniatura en móvil/tablet.
4. Ajusta textos, formato, plantilla y preset editorial.
5. Ejecuta `Revisar imprenta` o `Preflight + PDF`.
6. Exporta el proyecto en JSON si quieres conservar una copia.

## Publicación en GitHub Pages

Sube el contenido del proyecto a un repositorio y activa GitHub Pages desde la rama principal.

No requiere build ni servidor.

Si al publicar sigues viendo una versión antigua, fuerza recarga del navegador y borra caché del sitio. Esta versión actualiza el service worker a `fotolibro-studio-v15-8-final-github-20260622`.

## Pruebas

```bash
npm test
```

El test comprueba estructura, sintaxis, PWA, CSP, guardado local, revisión de imprenta, drag & drop, selector de estilos, navegación móvil y ausencia de dependencias externas.

## Límites reales

- La generación final de PDF sigue dependiendo del navegador.
- Para imprenta profesional, el preflight ayuda mucho, pero no sustituye una revisión humana de sangrado, color y acabado.
- Álbumes enormes dependen de la memoria del dispositivo.
- No es SaaS: no incluye login, usuarios, pagos, colaboración ni almacenamiento cloud.

## Privacidad

Todo funciona localmente. Las fotos no se suben a internet.
