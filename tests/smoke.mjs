import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const requiredFiles = [
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'sw.js',
  'assets/icon.svg',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'README.md',
  'SECURITY.md',
  'CHANGELOG.md',
  'LICENSE'
];

for (const file of requiredFiles) {
  assert.ok(existsSync(file), `Falta ${file}`);
}

execFileSync(process.execPath, ['--check', 'app.js'], { stdio: 'pipe' });
execFileSync(process.execPath, ['--check', 'sw.js'], { stdio: 'pipe' });

const index = readFileSync('index.html', 'utf8');
const css = readFileSync('style.css', 'utf8');
const app = readFileSync('app.js', 'utf8');
const sw = readFileSync('sw.js', 'utf8');
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));

const requiredIds = [
  'title', 'subtitle', 'format', 'theme', 'darkBtn', 'printBtn', 'storageStatus',
  'file', 'photoDropzone', 'autoBtn', 'clearPhotos', 'photos', 'addPage', 'dupPage', 'delPage',
  'addText', 'addSticker', 'undo', 'redo', 'pages', 'pageList', 'props',
  'propText', 'x', 'y', 'w', 'h', 'zoom', 'rot', 'front', 'back', 'deleteEl',
  'showSafe', 'showBleed', 'preflightBtn', 'preflightReport', 'quality', 'prunePhotos',
  'saveJson', 'loadJson', 'jsonFile', 'saveHtml', 'resetProject', 'skinGrid'
];

for (const id of requiredIds) {
  assert.match(index, new RegExp(`id=["']${id}["']`), `Falta id #${id}`);
}

assert.match(index, /Content-Security-Policy/, 'Falta CSP');
assert.equal(manifest.display, 'standalone', 'Manifest debe ser standalone');
assert.match(manifest.name, /FotoLibro Studio/, 'Manifest debe tener nombre público limpio');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3, 'Faltan iconos PWA');
assert.match(sw, /sameOrigin/, 'El service worker debe filtrar por mismo origen');
assert.match(app, /indexedDB/, 'Debe usar IndexedDB');
assert.match(app, /optimizeImageFile/, 'Debe optimizar imágenes localmente');
assert.match(app, /collectPreflight/, 'Debe incluir preflight de imprenta');
assert.match(app, /elementPrintDpi/, 'Debe estimar resolución de impresión');
assert.match(app, /pruneUnusedPhotos/, 'Debe poder eliminar fotos no usadas');
assert.match(app, /installPhotoDropzone/, 'Debe incluir drag and drop real para importar fotos');
assert.match(app, /addPhotoToPage/, 'Debe permitir añadir fotos con toque o drop sobre página');
assert.match(app, /hasImageFiles/, 'Debe validar ficheros de imagen al arrastrar');
assert.match(app, /isEditableTarget/, 'Debe proteger edición de campos frente a atajos globales');
assert.match(css, /pageViewport/, 'Debe existir contenedor responsive del lienzo');
assert.match(css, /dropZone/, 'Debe existir zona visual de drag and drop');
assert.match(css, /jumpBar/, 'Debe existir navegación rápida móvil/tablet');
assert.match(css, /@page/, 'Debe definir reglas de página para impresión');
assert.match(index, /FotoLibro Studio/, 'Debe mostrar nombre público limpio');
assert.doesNotMatch(index, /Drop Skins|IndexedDB · preflight · GitHub Pages|Preflight \+ PDF/, 'La UI pública no debe enseñar jerga técnica ni nombre interno');
assert.match(index, /data-theme=["']dark["']/, 'El modo oscuro debe ser la experiencia inicial');
assert.match(css, /V15.8|Final GitHub Responsive Polish|Editorial Premium/, 'La hoja de estilos debe ser la edición editorial premium final');
assert.match(app, /15\.8\.0-final-github/, 'La versión JS debe ser V15.8 Final GitHub');
assert.match(css + app, /Editorial|Ébano|Museo|skin-swatch|featuredSkins|moreSkins/, 'Debe incluir presets editoriales premium con swatches y estilos plegados');
assert.doesNotMatch(index + css + app + sw, /https?:\/\//, 'No debe haber dependencias externas');

console.log('Smoke tests OK: estructura, sintaxis, PWA, CSP y checks críticos verificados.');
