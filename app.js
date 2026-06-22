'use strict';

const VERSION = '15.8.0-final-github';
const STORAGE_KEY = 'fotolibro-studio-pro-v15';
const THEME_KEY = 'fotolibro-theme-mode';
const VALID_UI_MODES = new Set(['dark', 'light']);
const DB_NAME = 'fotolibro-studio-pro-db';
const DB_STORE = 'projects';
const DB_PROJECT_KEY = 'current';
const MAX_IMAGE_SIDE = 2800;
const IMAGE_QUALITY = 0.84;
const PRINT_DPI = 300;
const MIN_PRINT_DPI = 180;
const MAX_BATCH_IMPORT = 80;
const HEAVY_PROJECT_MB = 120;
const VERY_HEAVY_PROJECT_MB = 220;
const MAX_IMPORT_PAGES = 300;
const MAX_IMPORT_ELEMENTS_PER_PAGE = 250;
const MAX_IMPORT_PHOTOS = 600;
const SAFE_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_THEMES = new Set(['classic', 'travel', 'wedding', 'vintage', 'modern', 'darkbook', 'kids', 'xmas', 'editorial', 'luxury', 'memory', 'minimal', 'cinema', 'ocean', 'botanic', 'sunset']);
const SKINS = [
  ['classic','Editorial','lino, crema y tinta'], ['minimal','Museo','blanco limpio pro'], ['wedding','Boda','luz suave y oro'], ['modern','Galería','fotógrafo contemporáneo'],
  ['luxury','Ébano','negro y dorado'], ['vintage','Archivo','papel noble'], ['travel','Mediterráneo','postal cálida'], ['editorial','Revista','boutique editorial'],
  ['memory','Memoria','sepia familiar'], ['darkbook','Nocturno','álbum oscuro premium'], ['ocean','Costa azul','azul sereno'], ['botanic','Botánico','verde orgánico'],
  ['cinema','Cine noir','contraste nocturno'], ['sunset','Atardecer','dorado cálido'], ['kids','Infantil','color ilustrado'], ['xmas','Invierno','hogar cálido']
];
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const uid = () => Math.random().toString(36).slice(2, 9);
const deepClone = value => JSON.parse(JSON.stringify(value));

const clamp = (value, min, max) => Math.min(max, Math.max(min, numberOr(value, min)));
const limitString = (value, max = 3000) => String(value ?? '').slice(0, max);
const isEditableTarget = target => target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);
const memoryStorage = new Map();

function storageGet(key) {
  try { return localStorage.getItem(key) ?? memoryStorage.get(key) ?? null; } catch { return memoryStorage.get(key) ?? null; }
}

function storageSet(key, value) {
  try { localStorage.setItem(key, value); memoryStorage.set(key, value); return true; } catch { memoryStorage.set(key, value); return false; }
}

function storageRemove(key) {
  memoryStorage.delete(key);
  try { localStorage.removeItem(key); } catch {}
}

function isSafeImageSource(src) {
  const value = String(src || '');
  return value.startsWith('data:image/') || value.startsWith('blob:');
}

function idbAvailable() {
  return 'indexedDB' in window;
}

function openDb() {
  return new Promise((resolve, reject) => {
    if (!idbAvailable()) {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Error abriendo IndexedDB'));
  });
}

async function idbGet(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const request = tx.objectStore(DB_STORE).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Error leyendo IndexedDB'));
    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

async function idbSet(key, value) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(value, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Error guardando IndexedDB')); };
  });
}

async function idbDelete(key) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error || new Error('Error borrando IndexedDB')); };
  });
}

function safeUiMode() {
  const mode = storageGet(THEME_KEY) || 'dark';
  return VALID_UI_MODES.has(mode) ? mode : 'dark';
}

function hasImageFiles(dataTransfer) {
  if (!dataTransfer) return false;
  const items = [...(dataTransfer.items || [])];
  if (items.length) return items.some(item => item.kind === 'file' && SAFE_IMAGE_TYPES.has(item.type));
  return [...(dataTransfer.files || [])].some(file => SAFE_IMAGE_TYPES.has(file.type));
}


const state = {
  title: 'Mi fotolibro',
  subtitle: 'Recuerdos seleccionados',
  format: 'landscape',
  theme: 'classic',
  photos: [],
  pages: [],
  selectedPage: 0,
  selectedEl: null,
  history: [],
  future: [],
  showSafe: true,
  showBleed: true,
  lastSaveOk: true,
  lastSaveMessage: 'Proyecto listo.'
};

const pageSize = () => {
  if (state.format === 'portrait') return [595, 842];
  if (state.format === 'square') return [720, 720];
  return [842, 595];
};


function pageMm() {
  if (state.format === 'portrait') return [210, 297];
  if (state.format === 'square') return [210, 210];
  return [297, 210];
}

function pxToMm(value, axis = 'x') {
  const [pw, ph] = pageSize();
  const [mw, mh] = pageMm();
  return value * (axis === 'y' ? mh / ph : mw / pw);
}

function elementPrintDpi(element, photo) {
  if (!element || !photo || !element.w || !element.h) return 0;
  const effectiveW = Math.max(1, element.w * numberOr(element.zoom, 1));
  const effectiveH = Math.max(1, element.h * numberOr(element.zoom, 1));
  const printedWidthInches = Math.max(0.01, pxToMm(effectiveW, 'x') / 25.4);
  const printedHeightInches = Math.max(0.01, pxToMm(effectiveH, 'y') / 25.4);
  const sourceW = numberOr(photo.w, photo.storedW || 0);
  const sourceH = numberOr(photo.h, photo.storedH || 0);
  return Math.floor(Math.min(sourceW / printedWidthInches, sourceH / printedHeightInches));
}

function usedPhotoIds() {
  return new Set(state.pages.flatMap(page => page.els.filter(element => element.type === 'photo' && element.photoId).map(element => element.photoId)));
}

function photoById(id) {
  return state.photos.find(photo => photo.id === id) || null;
}

function docState() {
  return {
    title: state.title,
    subtitle: state.subtitle,
    format: state.format,
    theme: state.theme,
    pages: deepClone(state.pages),
    showSafe: state.showSafe,
    showBleed: state.showBleed
  };
}

function projectState() {
  return {
    app: 'FotoLibro Studio',
    version: VERSION,
    title: state.title,
    subtitle: state.subtitle,
    format: state.format,
    theme: state.theme,
    pages: deepClone(state.pages),
    photos: deepClone(state.photos),
    showSafe: state.showSafe,
    showBleed: state.showBleed
  };
}

function snap() {
  const snapshot = JSON.stringify(docState());
  if (state.history[state.history.length - 1] !== snapshot) {
    state.history.push(snapshot);
    if (state.history.length > 80) state.history.shift();
  }
  state.future = [];
  updateUndoRedo();
}

function restoreDoc(serialized) {
  const restored = JSON.parse(serialized);
  Object.assign(state, normalizeProject(restored, false));
  state.selectedEl = null;
  state.selectedPage = Math.min(state.selectedPage, Math.max(0, state.pages.length - 1));
  render();
  persist();
}

function undo() {
  if (!state.history.length) return;
  state.future.push(JSON.stringify(docState()));
  const previous = state.history.pop();
  restoreDoc(previous);
  updateUndoRedo();
}

function redo() {
  if (!state.future.length) return;
  state.history.push(JSON.stringify(docState()));
  const next = state.future.pop();
  restoreDoc(next);
  updateUndoRedo();
}

function normalizeProject(input, includePhotos = true) {
  const safe = input && typeof input === 'object' ? input : {};
  const requestedTheme = limitString(safe.theme || 'classic', 32).replace(/[^a-z0-9-]/gi, '') || 'classic';
  return {
    title: limitString(safe.title || 'Mi fotolibro', 120),
    subtitle: limitString(safe.subtitle || 'Recuerdos seleccionados', 180),
    format: ['landscape', 'portrait', 'square'].includes(safe.format) ? safe.format : 'landscape',
    theme: ALLOWED_THEMES.has(requestedTheme) ? requestedTheme : 'classic',
    pages: Array.isArray(safe.pages) ? safe.pages.slice(0, MAX_IMPORT_PAGES).map(normalizePage).filter(Boolean) : [],
    photos: includePhotos && Array.isArray(safe.photos) ? safe.photos.slice(0, MAX_IMPORT_PHOTOS).map(normalizePhoto).filter(Boolean) : state.photos,
    showSafe: typeof safe.showSafe === 'boolean' ? safe.showSafe : true,
    showBleed: typeof safe.showBleed === 'boolean' ? safe.showBleed : true
  };
}

function normalizePage(page, index) {
  const p = page && typeof page === 'object' ? page : {};
  return {
    id: limitString(p.id || uid(), 64),
    name: limitString(p.name || (index === 0 ? 'Portada' : `Página ${index + 1}`), 80),
    els: Array.isArray(p.els) ? p.els.slice(0, MAX_IMPORT_ELEMENTS_PER_PAGE).map(normalizeElement).filter(Boolean) : []
  };
}

function normalizeElement(el) {
  if (!el || typeof el !== 'object') return null;
  const type = ['photo', 'text', 'sticker'].includes(el.type) ? el.type : 'text';
  return {
    id: limitString(el.id || uid(), 64),
    type,
    text: limitString(el.text || (type === 'sticker' ? '★' : ''), type === 'text' ? 5000 : 12),
    photoId: el.photoId ? limitString(el.photoId, 64) : null,
    x: clamp(el.x, -5000, 5000),
    y: clamp(el.y, -5000, 5000),
    w: clamp(el.w, 20, 5000),
    h: clamp(el.h, 20, 5000),
    z: clamp(el.z, -999, 9999),
    rot: clamp(el.rot, -360, 360),
    zoom: clamp(el.zoom, 0.2, 3),
    fs: clamp(el.fs, 8, 160)
  };
}

function normalizePhoto(photo) {
  if (!photo || typeof photo !== 'object' || !photo.src || !isSafeImageSource(photo.src)) return null;
  return {
    id: limitString(photo.id || uid(), 64),
    name: limitString(photo.name || 'foto', 180),
    size: clamp(photo.size, 0, 250 * 1024 * 1024),
    src: String(photo.src),
    w: clamp(photo.w, 0, 30000),
    h: clamp(photo.h, 0, 30000),
    storedW: clamp(photo.storedW || photo.w, 0, 30000),
    storedH: clamp(photo.storedH || photo.h, 0, 30000),
    orientation: photo.orientation === 'vertical' ? 'vertical' : 'horizontal',
    low: Boolean(photo.low)
  };
}

function numberOr(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function persist() {
  const payload = projectState();
  state.lastSaveMessage = 'Guardando cambios...';
  updateStorageStatus();

  idbSet(DB_PROJECT_KEY, payload)
    .then(() => {
      storageSet(STORAGE_KEY, JSON.stringify({ ...payload, photos: [] }));
      state.lastSaveOk = true;
      state.lastSaveMessage = 'Guardado automático correcto.';
      updateStorageStatus();
    })
    .catch(error => {
      const fallbackOk = storageSet(STORAGE_KEY, JSON.stringify(payload));
      state.lastSaveOk = fallbackOk;
      state.lastSaveMessage = fallbackOk
        ? 'Guardado automático correcto.'
        : 'No se pudo guardar todo en el navegador. Exporta JSON y reduce el tamaño de las fotos.';
      if (!fallbackOk) console.warn(state.lastSaveMessage, error);
      updateStorageStatus();
    });
}

async function loadPersist() {
  try {
    let saved = null;
    try { saved = await idbGet(DB_PROJECT_KEY); } catch (error) { console.warn('IndexedDB no disponible al cargar.', error); }
    if (!saved) saved = JSON.parse(storageGet(STORAGE_KEY) || 'null');
    if (saved) Object.assign(state, normalizeProject(saved, true));
  } catch (error) {
    console.warn('No se pudo cargar el proyecto local.', error);
  }
}

function newPage(name = 'Página') {
  const [pw] = pageSize();
  state.pages.push({
    id: uid(),
    name,
    els: [{
      id: uid(),
      type: 'text',
      text: state.pages.length ? 'Nuevo recuerdo' : state.title,
      x: 70,
      y: 60,
      w: pw - 140,
      h: 70,
      z: 2,
      rot: 0,
      zoom: 1,
      fs: state.pages.length ? 28 : 46
    }]
  });
  state.selectedPage = state.pages.length - 1;
}

function coverTemplate() {
  const [pw, ph] = pageSize();
  return [
    { id: uid(), type: 'text', text: state.title, x: 60, y: 55, w: pw - 120, h: 80, z: 3, rot: 0, zoom: 1, fs: 48 },
    { id: uid(), type: 'text', text: state.subtitle, x: 65, y: 130, w: pw - 130, h: 45, z: 3, rot: 0, zoom: 1, fs: 22 }
  ];
}

function slots(template, photos = []) {
  const [pw, ph] = pageSize();
  const m = 42;
  const base = { z: 1, rot: 0, zoom: 1 };
  let rects = [];
  if (template === 'cover') rects = [[m, ph * 0.32, pw - 2 * m, ph * 0.56]];
  if (template === 'two') rects = [[m, 90, (pw - 3 * m) / 2, ph - 140], [2 * m + (pw - 3 * m) / 2, 90, (pw - 3 * m) / 2, ph - 140]];
  if (template === 'hero') rects = [[m, m, pw - 2 * m, ph * 0.55], [m, ph * 0.65, (pw - 3 * m) / 2, ph * 0.25], [2 * m + (pw - 3 * m) / 2, ph * 0.65, (pw - 3 * m) / 2, ph * 0.25]];
  if (template === 'grid4') rects = [[m, m, (pw - 3 * m) / 2, (ph - 3 * m) / 2], [2 * m + (pw - 3 * m) / 2, m, (pw - 3 * m) / 2, (ph - 3 * m) / 2], [m, 2 * m + (ph - 3 * m) / 2, (pw - 3 * m) / 2, (ph - 3 * m) / 2], [2 * m + (pw - 3 * m) / 2, 2 * m + (ph - 3 * m) / 2, (pw - 3 * m) / 2, (ph - 3 * m) / 2]];
  if (template === 'full') rects = [[18, 18, pw - 36, ph - 36]];
  if (template === 'magazine') rects = [[m, m, pw * 0.48, ph - 2 * m], [pw * 0.55, m, pw * 0.38, ph * 0.38], [pw * 0.55, ph * 0.52, pw * 0.38, ph * 0.36]];
  return rects.map((r, i) => ({
    id: uid(),
    type: 'photo',
    photoId: photos[i]?.id || null,
    x: Math.round(r[0]),
    y: Math.round(r[1]),
    w: Math.round(r[2]),
    h: Math.round(r[3]),
    ...base
  }));
}

function applyTemplate(template) {
  snap();
  let page = state.pages[state.selectedPage];
  if (!page) {
    newPage();
    page = state.pages[0];
  }
  const amount = template === 'grid4' ? 4 : template === 'two' ? 2 : template === 'full' ? 1 : 3;
  const nextPhotos = state.photos.slice(0, amount);
  page.els = template === 'cover' ? [...coverTemplate(), ...slots('cover', nextPhotos)] : slots(template, nextPhotos);
  render();
  persist();
}

function autoLayout() {
  if (!state.photos.length) {
    alert('Primero carga fotos.');
    return;
  }
  snap();
  state.pages = [];
  state.pages.push({ id: uid(), name: 'Portada', els: [...coverTemplate(), ...slots('cover', [state.photos[0]])] });
  let i = 1;
  while (i < state.photos.length) {
    const remaining = state.photos.length - i;
    const batch = state.photos.slice(i, i + 4);
    const landscape = batch.filter(photo => photo.orientation === 'horizontal').length;
    const template = remaining === 1 ? 'full' : landscape >= 2 ? 'hero' : remaining >= 4 ? 'grid4' : 'two';
    state.pages.push({ id: uid(), name: `Página ${state.pages.length}`, els: slots(template, batch) });
    i += template === 'grid4' ? 4 : template === 'two' ? 2 : template === 'full' ? 1 : 3;
  }
  state.selectedPage = 0;
  state.selectedEl = null;
  render();
  persist();
}

function getThemeColor(theme, fallback = '#070911') {
  const colors = {
    classic:'#e8d8c4', travel:'#e7b869', wedding:'#f7c9dd', vintage:'#b8844f', modern:'#e9eff8', darkbook:'#080b12', kids:'#ffd166', xmas:'#8f1d2c', editorial:'#f1efe7', luxury:'#060504', memory:'#c99a68', minimal:'#ffffff', cinema:'#050816', ocean:'#064e79', botanic:'#17452a', sunset:'#c75b20'
  };
  return colors[theme] || fallback;
}

function render() {
  document.body.dataset.theme = safeUiMode();
  document.body.className = `theme-${state.theme}`;
  $('#title').value = state.title;
  $('#subtitle').value = state.subtitle;
  $('#format').value = state.format;
  $('#theme').value = state.theme;
  
  const darkMode = document.body.dataset.theme === 'dark';
  $('#darkBtn').textContent = darkMode ? 'Modo claro' : 'Modo oscuro';
  $('#darkBtn').setAttribute('aria-pressed', String(darkMode));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', darkMode ? getThemeColor(state.theme, '#070911') : '#f5f2ec');
  $('#showSafe').checked = state.showSafe;
  $('#showBleed').checked = state.showBleed;
  renderSkins();
  renderPhotos();
  renderPages();
  renderList();
  renderProps();
  audit();
  updateUndoRedo();
  updateStorageStatus();
}

function renderSkins() {
  const box = $('#skinGrid');
  if (!box) return;
  box.textContent = '';

  const makeCard = ([id, name, description]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `skinCard skin-${id}${state.theme === id ? ' active' : ''}`;
    button.setAttribute('aria-pressed', String(state.theme === id));
    button.dataset.skin = id;

    const swatch = document.createElement('span');
    swatch.className = 'skinSwatch';
    const label = document.createElement('strong');
    label.textContent = name;
    const small = document.createElement('small');
    small.textContent = description;

    button.append(swatch, label, small);
    button.onclick = () => {
      if (state.theme === id) return;
      snap();
      state.theme = id;
      render();
      persist();
    };
    return button;
  };

  const featured = document.createElement('div');
  featured.className = 'featuredSkins';
  SKINS.slice(0, 6).forEach(skin => featured.appendChild(makeCard(skin)));
  box.appendChild(featured);

  const extra = document.createElement('details');
  extra.className = 'moreSkins';
  const summary = document.createElement('summary');
  summary.textContent = 'Más estilos';
  const extraGrid = document.createElement('div');
  extraGrid.className = 'extraSkinGrid';
  SKINS.slice(6).forEach(skin => extraGrid.appendChild(makeCard(skin)));
  extra.append(summary, extraGrid);
  box.appendChild(extra);
}

function renderPhotos() {
  const box = $('#photos');
  box.textContent = '';
  if (!state.photos.length) {
    const empty = document.createElement('div');
    empty.className = 'emptyPhotos';
    empty.textContent = 'Todavía no hay fotos. Arrastra imágenes arriba para empezar.';
    box.appendChild(empty);
    return;
  }
  state.photos.forEach((photo, index) => {
    const thumb = document.createElement('div');
    thumb.className = `thumb ${photo.low ? 'bad' : 'ok'}`;
    thumb.draggable = true;
    thumb.tabIndex = 0;
    thumb.dataset.photoId = photo.id;
    thumb.title = 'Arrastra a una página o toca para añadirla';
    thumb.setAttribute('role', 'button');
    thumb.setAttribute('aria-label', `Añadir ${photo.name} a la página seleccionada`);
    thumb.ondragstart = event => {
      event.dataTransfer.setData('photoId', photo.id);
      event.dataTransfer.effectAllowed = 'copy';
    };
    thumb.onclick = () => {
      snap();
      addPhotoToPage(photo.id, state.selectedPage);
      render();
      persist();
    };
    thumb.onkeydown = event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      thumb.click();
    };

    const img = document.createElement('img');
    img.src = photo.src;
    img.alt = photo.name;

    const small = document.createElement('small');
    small.textContent = String(index + 1);

    thumb.append(img, small);
    box.appendChild(thumb);
  });
}

function addPhotoToPage(photoId, pageIndex = state.selectedPage, clientX = null, clientY = null, pageNode = null, offset = 0) {
  const page = state.pages[pageIndex];
  if (!page || !photoById(photoId)) return false;
  const [pw, ph] = pageSize();
  let x = Math.round((pw - 220) / 2 + offset * 18);
  let y = Math.round((ph - 160) / 2 + offset * 18);

  if (pageNode && Number.isFinite(clientX) && Number.isFinite(clientY)) {
    const rect = pageNode.getBoundingClientRect();
    const scaleX = pageNode.offsetWidth / Math.max(1, rect.width);
    const scaleY = pageNode.offsetHeight / Math.max(1, rect.height);
    x = Math.round((clientX - rect.left) * scaleX - 110 + offset * 14);
    y = Math.round((clientY - rect.top) * scaleY - 80 + offset * 14);
  }

  page.els.push({
    id: uid(),
    type: 'photo',
    photoId,
    x: clamp(x, -80, pw - 40),
    y: clamp(y, -80, ph - 40),
    w: 220,
    h: 160,
    z: Math.max(1, ...page.els.map(element => element.z || 1)) + 1,
    rot: 0,
    zoom: 1,
    fs: 28
  });
  state.selectedPage = pageIndex;
  state.selectedEl = null;
  return true;
}

function getPageScale() {
  const [pw] = pageSize();
  const main = $('.main');
  const mainWidth = main ? main.clientWidth : window.innerWidth;
  const available = Math.max(300, Math.min(window.innerWidth, mainWidth) - 56);
  return Math.min(1, Math.max(0.32, available / pw));
}

function renderPages() {
  const box = $('#pages');
  box.textContent = '';
  const [pw, ph] = pageSize();
  const scale = getPageScale();

  state.pages.forEach((page, pageIndex) => {
    const wrap = document.createElement('div');
    wrap.className = 'pageWrap';
    wrap.style.width = `${Math.round(pw * scale)}px`;

    const title = document.createElement('div');
    title.className = 'pageTitle';
    title.textContent = page.name;

    const viewport = document.createElement('div');
    viewport.className = 'pageViewport';
    viewport.style.width = `${Math.round(pw * scale)}px`;
    viewport.style.height = `${Math.round(ph * scale)}px`;

    const scaler = document.createElement('div');
    scaler.className = 'pageScaler';
    scaler.style.width = `${pw}px`;
    scaler.style.height = `${ph}px`;
    scaler.style.transform = `scale(${scale})`;

    const pageNode = document.createElement('div');
    pageNode.className = `page ${state.format}${pageIndex === state.selectedPage ? ' selected' : ''}`;
    pageNode.onclick = () => {
      state.selectedPage = pageIndex;
      state.selectedEl = null;
      render();
    };
    pageNode.ondragover = event => {
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      event.preventDefault();
    };
    pageNode.ondrop = async event => {
      event.preventDefault();
      const droppedFiles = event.dataTransfer?.files || [];
      if (droppedFiles.length && hasImageFiles(event.dataTransfer)) {
        const loaded = await files(droppedFiles, { snapBefore: false, renderAfter: false, persistAfter: false });
        if (!loaded.length) return;
        snap();
        loaded.slice(0, 6).forEach((photo, offset) => addPhotoToPage(photo.id, pageIndex, event.clientX, event.clientY, pageNode, offset));
        render();
        persist();
        return;
      }

      const photoId = event.dataTransfer.getData('photoId');
      if (!photoId) return;
      snap();
      addPhotoToPage(photoId, pageIndex, event.clientX, event.clientY, pageNode);
      render();
      persist();
    };

    page.els.slice().sort((a, b) => (a.z || 0) - (b.z || 0)).forEach(element => pageNode.appendChild(drawEl(element, pageIndex)));
    if (state.showSafe) pageNode.appendChild(Object.assign(document.createElement('div'), { className: 'safe' }));
    if (state.showBleed) pageNode.appendChild(Object.assign(document.createElement('div'), { className: 'bleed' }));

    scaler.appendChild(pageNode);
    viewport.appendChild(scaler);
    wrap.append(title, viewport);
    box.appendChild(wrap);
  });
}

function drawEl(element, pageIndex) {
  const node = document.createElement('div');
  node.className = `element ${element.type}${state.selectedEl === element.id ? ' selected' : ''}`;
  node.style.left = `${element.x}px`;
  node.style.top = `${element.y}px`;
  node.style.width = `${element.w}px`;
  node.style.height = `${element.h}px`;
  node.style.zIndex = String(element.z || 1);
  node.style.transform = `rotate(${element.rot || 0}deg)`;
  node.style.fontSize = `${element.fs || 28}px`;
  node.onclick = event => {
    event.stopPropagation();
    state.selectedPage = pageIndex;
    state.selectedEl = element.id;
    render();
  };

  if (element.type === 'photo') {
    node.classList.add('photo');
    const photo = state.photos.find(item => item.id === element.photoId);
    if (photo) {
      const img = document.createElement('img');
      img.src = photo.src;
      img.alt = photo.name;
      img.style.transform = `scale(${element.zoom || 1})`;
      node.appendChild(img);
    } else {
      const placeholder = document.createElement('div');
      placeholder.className = 'photoPlaceholder';
      placeholder.innerHTML = '<span>+</span><b>Suelta una foto</b><small>o toca una miniatura</small>';
      node.appendChild(placeholder);
    }
  }

  if (element.type === 'text') {
    node.classList.add('textEl');
    node.textContent = element.text || '';
  }

  if (element.type === 'sticker') {
    node.classList.add('sticker');
    node.textContent = element.text || '★';
  }

  const handle = document.createElement('div');
  handle.className = 'handle';
  node.appendChild(handle);
  makeDrag(node, element);
  makeResize(handle, element);
  return node;
}

function makeDrag(node, element) {
  let startX = 0;
  let startY = 0;
  let originalX = 0;
  let originalY = 0;
  let dragging = false;
  let recorded = false;

  node.onpointerdown = event => {
    if (event.target.classList.contains('handle')) return;
    event.preventDefault();
    state.selectedEl = element.id;
    dragging = true;
    recorded = false;
    startX = event.clientX;
    startY = event.clientY;
    originalX = element.x;
    originalY = element.y;
    node.setPointerCapture(event.pointerId);
  };

  node.onpointermove = event => {
    if (!dragging) return;
    const page = node.closest('.page');
    const scale = page ? page.getBoundingClientRect().width / page.offsetWidth : 1;
    const dx = (event.clientX - startX) / (scale || 1);
    const dy = (event.clientY - startY) / (scale || 1);
    if (!recorded && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
      snap();
      recorded = true;
    }
    element.x = Math.round(originalX + dx);
    element.y = Math.round(originalY + dy);
    node.style.left = `${element.x}px`;
    node.style.top = `${element.y}px`;
  };

  node.onpointerup = () => {
    if (!dragging) return;
    dragging = false;
    if (recorded) persist();
    renderProps();
  };
}

function makeResize(handle, element) {
  let startX = 0;
  let startY = 0;
  let originalW = 0;
  let originalH = 0;
  let dragging = false;
  let recorded = false;

  handle.onpointerdown = event => {
    event.stopPropagation();
    event.preventDefault();
    dragging = true;
    recorded = false;
    startX = event.clientX;
    startY = event.clientY;
    originalW = element.w;
    originalH = element.h;
    handle.setPointerCapture(event.pointerId);
  };

  handle.onpointermove = event => {
    if (!dragging) return;
    const page = handle.closest('.page');
    const scale = page ? page.getBoundingClientRect().width / page.offsetWidth : 1;
    const dx = (event.clientX - startX) / (scale || 1);
    const dy = (event.clientY - startY) / (scale || 1);
    if (!recorded && (Math.abs(dx) > 1 || Math.abs(dy) > 1)) {
      snap();
      recorded = true;
    }
    element.w = Math.max(30, Math.round(originalW + dx));
    element.h = Math.max(30, Math.round(originalH + dy));
    const parent = handle.parentElement;
    parent.style.width = `${element.w}px`;
    parent.style.height = `${element.h}px`;
  };

  handle.onpointerup = () => {
    if (!dragging) return;
    dragging = false;
    if (recorded) persist();
    renderProps();
  };
}

function renderList() {
  const list = $('#pageList');
  list.textContent = '';
  state.pages.forEach((page, index) => {
    const button = document.createElement('button');
    button.className = `pageBtn ${index === state.selectedPage ? 'active' : ''}`;

    const name = document.createElement('span');
    name.textContent = `${index + 1}. ${page.name}`;
    const count = document.createElement('span');
    count.textContent = `${page.els.length} capas`;

    button.append(name, count);
    button.onclick = () => {
      state.selectedPage = index;
      state.selectedEl = null;
      render();
    };
    list.appendChild(button);
  });
}

function selectedElement() {
  return state.pages[state.selectedPage]?.els.find(element => element.id === state.selectedEl) || null;
}

function renderProps() {
  const element = selectedElement();
  $('#noSel').classList.toggle('hidden', Boolean(element));
  $('#props').classList.toggle('hidden', !element);
  if (!element) return;
  $('#propText').value = element.text || '';
  $('#propText').disabled = element.type === 'photo';
  ['x', 'y', 'w', 'h'].forEach(key => {
    $(`#${key}`).value = Math.round(element[key] || 0);
  });
  $('#zoom').value = element.zoom || 1;
  $('#zoom').disabled = element.type !== 'photo';
  $('#rot').value = element.rot || 0;
}

function audit() {
  const messages = [];
  const low = state.photos.filter(photo => photo.low).length;
  const duplicates = [];
  const seen = new Set();
  const used = usedPhotoIds();
  const unused = state.photos.filter(photo => !used.has(photo.id)).length;
  state.photos.forEach(photo => {
    const key = `${photo.name}-${photo.size}`;
    if (seen.has(key)) duplicates.push(photo);
    seen.add(key);
  });
  const projectSizeMb = approximateProjectSizeMb();
  const preflight = collectPreflight();

  messages.push(`<b>${state.photos.length}</b> fotos cargadas · <b>${used.size}</b> usadas · <b>${unused}</b> sin usar.`);
  if (low) messages.push(`⚠️ ${low} fotos podrían tener resolución baja para impresión.`);
  if (duplicates.length) messages.push(`⚠️ ${duplicates.length} posibles duplicadas.`);
  messages.push(`<b>${state.pages.length}</b> páginas.`);
  messages.push(projectSizeMb > VERY_HEAVY_PROJECT_MB ? `⚠️ Proyecto muy pesado: ${projectSizeMb.toFixed(1)} MB.` : projectSizeMb > HEAVY_PROJECT_MB ? `⚠️ Proyecto grande: ${projectSizeMb.toFixed(1)} MB.` : `✅ Peso controlado: ${projectSizeMb.toFixed(1)} MB aprox.`);
  messages.push(preflight.errors.length ? `❌ Revisión de imprenta: ${preflight.errors.length} errores.` : preflight.warnings.length ? `⚠️ Revisión de imprenta: ${preflight.warnings.length} avisos.` : '✅ Revisión de imprenta sin errores críticos.');
  messages.push(state.photos.length > 250 ? '⚠️ Álbum grande: trabaja por bloques, elimina fotos no usadas y exporta JSON a menudo.' : '✅ Tamaño cómodo para navegador.');

  $('#quality').innerHTML = messages.join('<br>');
}
function approximateProjectSizeMb() {
  try {
    const docs = JSON.stringify({ ...docState(), photos: undefined }).length;
    const photos = state.photos.reduce((total, photo) => total + String(photo.src || '').length + String(photo.name || '').length + 200, 0);
    return (docs + photos) / 1024 / 1024;
  } catch {
    return 0;
  }
}


function collectPreflight() {
  const errors = [];
  const warnings = [];
  const info = [];
  const used = usedPhotoIds();
  const projectSizeMb = approximateProjectSizeMb();
  const [pw, ph] = pageSize();
  const safeMargin = 30;
  const bleedMargin = 12;

  if (!state.pages.length) errors.push('El proyecto no tiene páginas.');
  if (!state.photos.length) warnings.push('No hay fotos cargadas.');
  if (projectSizeMb > VERY_HEAVY_PROJECT_MB) warnings.push(`Proyecto muy pesado (${projectSizeMb.toFixed(1)} MB): elimina fotos no usadas o divídelo en varios álbumes.`);
  else if (projectSizeMb > HEAVY_PROJECT_MB) warnings.push(`Proyecto grande (${projectSizeMb.toFixed(1)} MB): revisa rendimiento antes de imprimir.`);

  const unused = state.photos.filter(photo => !used.has(photo.id));
  if (unused.length) warnings.push(`${unused.length} fotos cargadas no se usan en ninguna página.`);

  state.pages.forEach((page, pageIndex) => {
    if (!page.els.length) warnings.push(`Página ${pageIndex + 1} no tiene capas.`);
    page.els.forEach(element => {
      const label = `Página ${pageIndex + 1}`;
      if (element.w < 30 || element.h < 30) warnings.push(`${label}: una capa es demasiado pequeña.`);
      if (element.type === 'photo') {
        const photo = photoById(element.photoId);
        if (!photo) {
          errors.push(`${label}: hay un hueco de foto sin imagen asignada.`);
          return;
        }
        const dpi = elementPrintDpi(element, photo);
        if (dpi < MIN_PRINT_DPI) errors.push(`${label}: ${photo.name} queda a ${dpi} ppp aprox.; sube una foto de más resolución o reduce su tamaño en página.`);
        else if (dpi < PRINT_DPI) warnings.push(`${label}: ${photo.name} queda a ${dpi} ppp aprox.; aceptable, pero no ideal para imprenta premium.`);
      }
      const outsideSafe = element.x < safeMargin || element.y < safeMargin || element.x + element.w > pw - safeMargin || element.y + element.h > ph - safeMargin;
      if (outsideSafe && element.type === 'text') warnings.push(`${label}: texto cerca del borde; revisa margen seguro.`);
      const outsideBleed = element.x < -bleedMargin || element.y < -bleedMargin || element.x + element.w > pw + bleedMargin || element.y + element.h > ph + bleedMargin;
      if (outsideBleed) warnings.push(`${label}: una capa sobresale del área de sangrado.`);
    });
  });

  info.push(`Formato: ${state.format} · ${state.pages.length} páginas · ${state.photos.length} fotos cargadas.`);
  info.push(`Objetivo recomendado: ${PRINT_DPI} ppp; mínimo aceptable: ${MIN_PRINT_DPI} ppp.`);
  info.push('Para PDF: imprimir, destino “Guardar como PDF”, escala 100%, márgenes “ninguno” si el navegador lo permite.');
  return { errors, warnings, info };
}

function renderPreflightReport(result = collectPreflight()) {
  const node = $('#preflightReport');
  if (!node) return result;
  const lines = [];
  const status = result.errors.length ? 'bad' : result.warnings.length ? 'warn' : 'ok';
  const title = result.errors.length ? 'Revisión con errores' : result.warnings.length ? 'Revisión con avisos' : 'Revisión aprobada';
  lines.push(`<b class="${status}">${escapeHtml(title)}</b>`);
  result.errors.slice(0, 12).forEach(item => lines.push(`<div class="bad">❌ ${escapeHtml(item)}</div>`));
  result.warnings.slice(0, 12).forEach(item => lines.push(`<div class="warn">⚠️ ${escapeHtml(item)}</div>`));
  if (result.errors.length > 12) lines.push(`<div class="bad">… ${result.errors.length - 12} errores más.</div>`);
  if (result.warnings.length > 12) lines.push(`<div class="warn">… ${result.warnings.length - 12} avisos más.</div>`);
  if (!result.errors.length && !result.warnings.length) lines.push('<div class="ok">✅ Sin errores críticos de impresión detectados.</div>');
  result.info.forEach(item => lines.push(`<div>${escapeHtml(item)}</div>`));
  node.innerHTML = lines.join('');
  return result;
}

function printWithPreflight() {
  const result = renderPreflightReport();
  if (result.errors.length) {
    const proceed = confirm(`La revisión de imprenta detecta ${result.errors.length} errores. ¿Quieres abrir igualmente la impresión/PDF?`);
    if (!proceed) return;
  }
  window.print();
}

function pruneUnusedPhotos() {
  const used = usedPhotoIds();
  const before = state.photos.length;
  const kept = state.photos.filter(photo => used.has(photo.id));
  const removed = before - kept.length;
  if (!removed) {
    alert('No hay fotos sin usar que eliminar.');
    return;
  }
  if (!confirm(`Se eliminarán ${removed} fotos no usadas del proyecto local. ¿Continuar?`)) return;
  snap();
  state.photos = kept;
  render();
  persist();
}

async function files(fileList, options = {}) {
  const { snapBefore = true, renderAfter = true, persistAfter = true } = options;
  const incoming = [...fileList].filter(file => SAFE_IMAGE_TYPES.has(file.type));
  if (!incoming.length) {
    alert('No se han encontrado imágenes compatibles. Usa JPG, PNG, WEBP o GIF.');
    return [];
  }
  if (incoming.length > MAX_BATCH_IMPORT) {
    alert(`Carga demasiado grande en una sola tanda. Máximo recomendado por lote: ${MAX_BATCH_IMPORT} imágenes. Importa por bloques para evitar bloqueos de memoria.`);
    return [];
  }
  if (state.photos.length + incoming.length > MAX_IMPORT_PHOTOS) {
    alert(`Demasiadas fotos. Límite máximo: ${MAX_IMPORT_PHOTOS}. Elimina fotos no usadas o divide el álbum.`);
    return [];
  }

  const loaded = [];
  for (const file of incoming) {
    try {
      const optimized = await optimizeImageFile(file);
      loaded.push({
        id: uid(),
        name: file.name,
        size: file.size,
        src: optimized.src,
        w: optimized.originalW,
        h: optimized.originalH,
        storedW: optimized.storedW,
        storedH: optimized.storedH,
        orientation: optimized.originalW >= optimized.originalH ? 'horizontal' : 'vertical',
        low: optimized.originalW < 1400 || optimized.originalH < 1000
      });
    } catch (error) {
      console.warn(`No se pudo procesar ${file.name}`, error);
    }
  }

  if (!loaded.length) {
    alert('No se pudieron procesar las imágenes seleccionadas.');
    return [];
  }
  if (snapBefore) snap();
  state.photos.push(...loaded);
  const input = $('#file');
  if (input) input.value = '';
  if (renderAfter) render();
  if (persistAfter) persist();
  return loaded;
}

async function optimizeImageFile(file) {
  const image = await loadImageFromFile(file);
  const originalW = image.naturalWidth || image.width;
  const originalH = image.naturalHeight || image.height;
  const ratio = Math.min(1, MAX_IMAGE_SIDE / Math.max(originalW, originalH));
  const storedW = Math.max(1, Math.round(originalW * ratio));
  const storedH = Math.max(1, Math.round(originalH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = storedW;
  canvas.height = storedH;
  const context = canvas.getContext('2d', { alpha: false });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, storedW, storedH);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, storedW, storedH);

  return {
    src: canvas.toDataURL('image/jpeg', IMAGE_QUALITY),
    originalW,
    originalH,
    storedW,
    storedH
  };
}

function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagen no válida'));
    };
    image.src = url;
  });
}

function download(name, text, type = 'application/json') {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([text], { type }));
  anchor.download = name;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 500);
}

function exportProject() {
  download('fotolibro-proyecto.json', JSON.stringify(projectState(), null, 2));
}

function exportHtml() {
  const html = buildStaticHtml();
  download('fotolibro-export.html', html, 'text/html');
}

function buildStaticHtml() {
  const bodyClass = `theme-${escapeAttr(state.theme)}`;
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(state.title)} · FotoLibro</title>
<style>${staticExportCss()}</style>
</head>
<body class="${bodyClass}">
<header class="exportHeader"><h1>${escapeHtml(state.title)}</h1><p>${escapeHtml(state.subtitle)}</p></header>
<main class="exportPages">${state.pages.map(staticPage).join('\n')}</main>
<footer class="exportFooter">Exportado con FotoLibro Studio</footer>
</body>
</html>`;
}

function staticPage(page, index) {
  const elements = page.els.slice().sort((a, b) => (a.z || 0) - (b.z || 0)).map(staticElement).join('\n');
  return `<section class="pageWrap"><div class="pageTitle">${index + 1}. ${escapeHtml(page.name)}</div><div class="page ${escapeAttr(state.format)}">${elements}</div></section>`;
}

function staticElement(element) {
  const style = `left:${numberOr(element.x, 0)}px;top:${numberOr(element.y, 0)}px;width:${numberOr(element.w, 0)}px;height:${numberOr(element.h, 0)}px;z-index:${numberOr(element.z, 1)};transform:rotate(${numberOr(element.rot, 0)}deg);font-size:${numberOr(element.fs, 28)}px`;
  if (element.type === 'photo') {
    const photo = state.photos.find(item => item.id === element.photoId);
    if (!photo) return `<div class="element photo" style="${style}"></div>`;
    return `<div class="element photo" style="${style}"><img src="${escapeAttr(photo.src)}" alt="${escapeAttr(photo.name)}" style="transform:scale(${numberOr(element.zoom, 1)})"></div>`;
  }
  if (element.type === 'sticker') {
    return `<div class="element sticker" style="${style}">${escapeHtml(element.text || '★')}</div>`;
  }
  return `<div class="element textEl" style="${style}">${escapeHtml(element.text || '')}</div>`;
}

function staticExportCss() {
  return `body{margin:0;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#0b0d13;color:#f7efe6}.exportHeader,.exportFooter{text-align:center;padding:24px 12px}.exportHeader h1{margin:0;font-size:28px}.exportHeader p{margin:8px 0 0;color:#a59a8d}.exportPages{display:flex;flex-direction:column;align-items:center;gap:24px;padding:24px}.pageTitle{text-align:center;font-size:12px;color:#a59a8d;margin-bottom:7px}.page{width:842px;height:595px;border-radius:14px;box-shadow:0 22px 60px rgba(0,0,0,.22);position:relative;overflow:hidden;color:#1f1712}.page.portrait{width:595px;height:842px}.page.square{width:720px;height:720px}.page::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at 15% 8%,rgba(255,255,255,.32),transparent 24%),linear-gradient(135deg,rgba(255,255,255,.13),transparent 46%,rgba(0,0,0,.08));mix-blend-mode:soft-light}.element{position:absolute;box-sizing:border-box}.photo{overflow:hidden;background:#eee;border-radius:12px;box-shadow:0 10px 24px rgba(0,0,0,.10)}.photo img{width:100%;height:100%;object-fit:cover;display:block;transform-origin:center}.textEl{padding:8px;white-space:pre-wrap;line-height:1.2}.sticker{display:flex;align-items:center;justify-content:center}.theme-classic .page{background:radial-gradient(circle at 16% 14%,rgba(255,255,255,.7),transparent 25%),linear-gradient(135deg,#fffaf2,#eadcc8 64%,#d8c2a5)}.theme-travel .page{background:linear-gradient(135deg,#fff6dc,#f2c078 54%,#b9e3ff)}.theme-travel .page::before{content:"";position:absolute;inset:19px;border:2px solid rgba(122,82,31,.22);border-radius:20px}.theme-wedding .page{background:radial-gradient(circle at 16% 12%,#fff,transparent 25%),linear-gradient(135deg,#fff8fb,#ffdbe9 62%,#f4b7cc)}.theme-vintage .page{background:radial-gradient(circle at 25% 18%,rgba(255,255,255,.34),transparent 22%),repeating-linear-gradient(0deg,rgba(68,41,20,.035) 0 1px,transparent 1px 5px),linear-gradient(135deg,#eadcc5,#c79662)}.theme-modern .page{background:linear-gradient(90deg,#2563eb 0 8px,transparent 8px),linear-gradient(135deg,#ffffff 0 70%,#e8f1ff 70%)}.theme-darkbook .page{background:radial-gradient(circle at top left,#2c3650,#090d16 68%);color:#f8fafc}.theme-darkbook .page::before,.theme-luxury .page::before{content:"";position:absolute;inset:20px;border:1px solid rgba(248,231,176,.34);border-radius:16px}.theme-kids .page{background:radial-gradient(circle at 13% 16%,#ffd166 0 10%,transparent 11%),radial-gradient(circle at 86% 18%,#7dd3fc 0 8%,transparent 9%),radial-gradient(circle at 70% 82%,#86efac 0 10%,transparent 11%),linear-gradient(135deg,#fff7c2,#fff9e9)}.theme-xmas .page{background:radial-gradient(circle at 12% 12%,rgba(255,255,255,.9),transparent 21%),linear-gradient(135deg,#fff8f4,#f4dfd8 58%,#d8ede2)}.theme-editorial .page{background:linear-gradient(90deg,#f7f5ee 0 58%,#e1ded2 58% 60%,#f0eee6 60%);color:#151515}.theme-luxury .page{background:radial-gradient(circle at 22% 14%,#564425,#060504 66%);color:#f8e7b0}.theme-memory .page{background:radial-gradient(circle at 17% 12%,rgba(255,255,255,.42),transparent 23%),linear-gradient(135deg,#f7eee2,#ddb486 62%,#b07843)}.theme-minimal .page{background:linear-gradient(135deg,#ffffff,#f7f7f5);color:#111827}.theme-cinema .page{background:repeating-linear-gradient(90deg,rgba(255,255,255,.035) 0 3px,transparent 3px 36px),radial-gradient(circle at top,#1c2346,#050816 72%);color:#f8fafc}.theme-ocean .page{background:radial-gradient(circle at top left,#e9feff,#83d8f6 35%,#075985 100%);color:#082f49}.theme-botanic .page{background:radial-gradient(circle at 8% 10%,rgba(187,247,208,.72),transparent 24%),radial-gradient(circle at 88% 86%,rgba(22,101,52,.38),transparent 25%),linear-gradient(135deg,#f7fee7,#bdecc9 48%,#17452a);color:#14301d}.theme-sunset .page{background:radial-gradient(circle at 18% 18%,rgba(255,255,255,.45),transparent 22%),linear-gradient(135deg,#fff4e6,#ffbf72 48%,#9a3412);color:#431407}@media(max-width:900px){.page{transform:scale(.7);transform-origin:top center;margin-bottom:-150px}.page.portrait{margin-bottom:-230px}.page.square{margin-bottom:-190px}}@media(max-width:620px){.page{transform:scale(.42);margin-bottom:-330px}.page.portrait{margin-bottom:-470px}.page.square{margin-bottom:-410px}.exportPages{padding:12px 0}}@page{margin:0}@media print{.exportHeader,.exportFooter,.pageTitle{display:none}.exportPages{padding:0;gap:0}.pageWrap{page-break-after:always}.page{box-shadow:none;border-radius:0;transform:none!important;margin:0!important;width:297mm!important;height:210mm!important}.page.portrait{width:210mm!important;height:297mm!important}.page.square{width:210mm!important;height:210mm!important}}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll('`', '&#096;');
}

function importProject(serialized) {
  const parsed = JSON.parse(serialized);
  snap();
  Object.assign(state, normalizeProject(parsed, true));
  if (!state.pages.length) newPage('Portada');
  state.selectedPage = 0;
  state.selectedEl = null;
  state.future = [];
  render();
  persist();
}

function updateUndoRedo() {
  const undoButton = $('#undo');
  const redoButton = $('#redo');
  if (undoButton) undoButton.disabled = state.history.length === 0;
  if (redoButton) redoButton.disabled = state.future.length === 0;
}

function updateStorageStatus() {
  const node = $('#storageStatus');
  if (!node) return;
  const sizeMb = approximateProjectSizeMb();
  node.textContent = state.lastSaveOk ? `${state.lastSaveMessage} Tamaño aprox.: ${sizeMb.toFixed(1)} MB.` : state.lastSaveMessage;
  node.className = `status ${state.lastSaveOk ? (sizeMb > 4 ? 'warn' : '') : 'bad'}`;
}

function installPhotoDropzone() {
  const dropzone = $('#photoDropzone');
  const fileInput = $('#file');
  if (!dropzone || !fileInput) return;

  const setActive = active => dropzone.classList.toggle('is-dragover', Boolean(active));
  ['dragenter', 'dragover'].forEach(type => {
    dropzone.addEventListener(type, event => {
      if (!hasImageFiles(event.dataTransfer)) return;
      event.preventDefault();
      setActive(true);
      event.dataTransfer.dropEffect = 'copy';
    });
  });
  ['dragleave', 'dragend'].forEach(type => dropzone.addEventListener(type, () => setActive(false)));
  dropzone.addEventListener('drop', event => {
    event.preventDefault();
    setActive(false);
    files(event.dataTransfer.files).catch(error => alert(`No se pudieron cargar las fotos: ${error.message}`));
  });
  dropzone.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    fileInput.click();
  });

  ['dragover', 'drop'].forEach(type => {
    document.addEventListener(type, event => {
      if (!hasImageFiles(event.dataTransfer)) return;
      event.preventDefault();
    });
  });
}

function bind() {
  ['title', 'subtitle', 'format', 'theme'].forEach(id => {
    $(`#${id}`).onchange = event => {
      snap();
      state[id] = event.target.value;
      render();
      persist();
    };
  });

  $('#file').onchange = event => files(event.target.files).catch(error => alert(`No se pudieron cargar las fotos: ${error.message}`));
  installPhotoDropzone();
  $('#addPage').onclick = () => { snap(); newPage(); render(); persist(); };
  $('#dupPage').onclick = () => {
    const page = state.pages[state.selectedPage];
    if (!page) return;
    snap();
    const copy = deepClone(page);
    copy.id = uid();
    copy.name = `${page.name} copia`;
    copy.els = copy.els.map(element => ({ ...element, id: uid() }));
    state.pages.splice(state.selectedPage + 1, 0, copy);
    state.selectedPage++;
    state.selectedEl = null;
    render();
    persist();
  };
  $('#delPage').onclick = () => {
    if (state.pages.length <= 1) return;
    snap();
    state.pages.splice(state.selectedPage, 1);
    state.selectedPage = Math.max(0, state.selectedPage - 1);
    state.selectedEl = null;
    render();
    persist();
  };
  $('#addText').onclick = () => {
    if (!state.pages[state.selectedPage]) newPage('Portada');
    snap();
    state.pages[state.selectedPage].els.push({ id: uid(), type: 'text', text: 'Nuevo texto', x: 80, y: 80, w: 260, h: 70, z: 99, rot: 0, zoom: 1, fs: 30 });
    render();
    persist();
  };
  $('#addSticker').onclick = () => {
    if (!state.pages[state.selectedPage]) newPage('Portada');
    snap();
    state.pages[state.selectedPage].els.push({ id: uid(), type: 'sticker', text: '★', x: 100, y: 100, w: 80, h: 80, z: 99, rot: 0, zoom: 1, fs: 44 });
    render();
    persist();
  };
  $('#autoBtn').onclick = autoLayout;
  $('#clearPhotos').onclick = () => {
    if (!confirm('¿Limpiar fotos cargadas? Las páginas conservarán huecos sin imagen.')) return;
    state.photos = [];
    render();
    persist();
  };
  $$('.tpl').forEach(button => { button.onclick = () => applyTemplate(button.dataset.tpl); });
  $('#darkBtn').onclick = () => {
    const mode = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    storageSet(THEME_KEY, mode);
    render();
  };
  $('#printBtn').onclick = printWithPreflight;
  $('#preflightBtn').onclick = () => renderPreflightReport();
  $('#showSafe').onchange = event => { snap(); state.showSafe = event.target.checked; render(); persist(); };
  $('#showBleed').onchange = event => { snap(); state.showBleed = event.target.checked; render(); persist(); };
  $('#saveJson').onclick = exportProject;
  $('#saveHtml').onclick = exportHtml;
  $('#prunePhotos').onclick = pruneUnusedPhotos;
  $('#loadJson').onclick = () => $('#jsonFile').click();
  $('#jsonFile').onchange = event => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importProject(reader.result);
      } catch (error) {
        alert(`JSON no válido: ${error.message}`);
      } finally {
        $('#jsonFile').value = '';
      }
    };
    reader.readAsText(file);
  };
  $('#undo').onclick = undo;
  $('#redo').onclick = redo;

  ['x', 'y', 'w', 'h', 'rot'].forEach(key => {
    $(`#${key}`).onchange = event => {
      const element = selectedElement();
      if (!element) return;
      snap();
      element[key] = Number(event.target.value);
      render();
      persist();
    };
  });

  let zoomRecorded = false;
  $('#zoom').oninput = event => {
    const element = selectedElement();
    if (!element) return;
    if (!zoomRecorded) {
      snap();
      zoomRecorded = true;
    }
    element.zoom = Number(event.target.value);
    renderPages();
  };
  $('#zoom').onchange = () => {
    zoomRecorded = false;
    persist();
    renderProps();
  };

  $('#propText').onchange = event => {
    const element = selectedElement();
    if (!element) return;
    snap();
    element.text = event.target.value;
    render();
    persist();
  };
  $('#deleteEl').onclick = () => {
    const page = state.pages[state.selectedPage];
    if (!page || !state.selectedEl) return;
    snap();
    page.els = page.els.filter(element => element.id !== state.selectedEl);
    state.selectedEl = null;
    render();
    persist();
  };
  $('#front').onclick = () => {
    const element = selectedElement();
    if (!element) return;
    snap();
    element.z = Math.max(1, ...state.pages[state.selectedPage].els.map(item => item.z || 1)) + 1;
    render();
    persist();
  };
  $('#back').onclick = () => {
    const element = selectedElement();
    if (!element) return;
    snap();
    element.z = Math.min(1, ...state.pages[state.selectedPage].els.map(item => item.z || 1)) - 1;
    render();
    persist();
  };
  $('#resetProject').onclick = () => {
    if (!confirm('¿Reiniciar el proyecto local? Exporta JSON antes si quieres conservarlo.')) return;
    storageRemove(STORAGE_KEY);
    idbDelete(DB_PROJECT_KEY).catch(error => console.warn('No se pudo borrar IndexedDB.', error));
    state.title = 'Mi fotolibro';
    state.subtitle = 'Recuerdos seleccionados';
    state.format = 'landscape';
    state.theme = 'classic';
    state.photos = [];
    state.pages = [];
    state.history = [];
    state.future = [];
    state.selectedPage = 0;
    state.selectedEl = null;
    newPage('Portada');
    render();
    persist();
  };

  document.onkeydown = event => {
    if (isEditableTarget(event.target)) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedEl) {
      $('#deleteEl').click();
      event.preventDefault();
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      undo();
      event.preventDefault();
    }
    if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 'y' || (event.shiftKey && event.key.toLowerCase() === 'z'))) {
      redo();
      event.preventDefault();
    }
    if (event.key === 'Escape') {
      state.selectedEl = null;
      render();
    }
  };
}

async function init() {
  await loadPersist();
  if (!state.pages.length) newPage('Portada');
  bind();
  render();
  persist();

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      renderPages();
      renderProps();
    }, 80);
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Service worker no registrado.', error));
  }
}

init().catch(error => {
  console.error('No se pudo iniciar FotoLibro Studio.', error);
  alert('No se pudo iniciar la app. Revisa la consola del navegador.');
});
