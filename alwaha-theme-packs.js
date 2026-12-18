(() => {
  'use strict';

  const DB_NAME = 'alwaha-theme-packs-v1';
  const DB_VERSION = 1;
  const STORE_ASSETS = 'assets';
  const STORE_META = 'meta';
  const MAX_ASSET_BYTES = 3 * 1024 * 1024;
  const MAX_PACK_BYTES = 10 * 1024 * 1024;
  const PACK_VERSION = '3.0.4-reference-matched-packs-20261218-v1';
  const SHARED_REFERENCE_ASSETS = [
    'home-theme-wallpaper-atlas.webp',
    'home-theme-hero-atlas.webp',
    'home-theme-gallery-atlas.webp',
    'home-story-waterfall.webp',
    'home-story-city.webp',
    'home-story-summer.webp',
    'home-story-winter.webp',
    'home-story-autumn.webp',
    'home-story-spring.webp'
  ];
  const SEASONS = {
    waterfall: { file: 'home-story-waterfall.webp', label: 'الطبيعة' },
    city: { file: 'home-story-city.webp', label: 'المدينة' },
    summer: { file: 'home-story-summer.webp', label: 'الصيف' },
    winter: { file: 'home-story-winter.webp', label: 'الشتاء' },
    autumn: { file: 'home-story-autumn.webp', label: 'الخريف' },
    spring: { file: 'home-story-spring.webp', label: 'الربيع' }
  };
  const PACKS = {
    default: {
      id: 'default', name: 'وهج الواحة', emoji: '✨',
      description: 'تخطيط ليلي سينمائي، حديقة مضيئة، شريط مشاهد وصناديق زجاجية.',
      primary: 'home-theme-wallpaper-atlas.webp',
      assets: [...SHARED_REFERENCE_ASSETS, 'bg-nebula.webp', 'bg-spring.webp', 'bg-summer.webp', 'bg-autumn.webp', 'bg-winter.webp']
    },
    oasis: {
      id: 'oasis', name: 'حدائق الواحة', emoji: '🌸',
      description: 'تخطيط حدائق الواحة بشبكة بطاقات 3×2 وخلفية جبلية مزهرة.',
      primary: 'home-theme-wallpaper-atlas.webp',
      assets: [...SHARED_REFERENCE_ASSETS, 'bg-aurora.webp', 'bg-spring.webp', 'bg-summer.webp', 'bg-autumn.webp', 'bg-winter.webp']
    },
    abyss: {
      id: 'abyss', name: 'العالم البلوري', emoji: '💎',
      description: 'لوحة معلومات زجاجية، شريط بحث، شلالات وبطاقات مضيئة.',
      primary: 'home-theme-wallpaper-atlas.webp',
      assets: [...SHARED_REFERENCE_ASSETS, 'bg-underwater.webp', 'bg-spring.webp', 'bg-summer.webp', 'bg-autumn.webp', 'bg-winter.webp']
    }
  };

  let dbPromise = null;
  let installPromise = null;
  const objectUrls = new Map();
  let activeSeasonFile = '';

  function safeStorageGet(key, fallback = '') {
    try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
  }
  function safeStorageSet(key, value) {
    try { localStorage.setItem(key, String(value)); return true; } catch { return false; }
  }

  const dispatch = (name, detail = {}) => {
    try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch {}
  };
  const toast = (message, kind = 'info') => {
    try {
      if (typeof window.triggerToastNotification === 'function') window.triggerToastNotification(message, kind);
      else console.info('[Alwaha Theme]', message);
    } catch { console.info('[Alwaha Theme]', message); }
  };

  function openDatabase() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('التخزين المحلي غير مدعوم على هذا الجهاز.'));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_ASSETS)) db.createObjectStore(STORE_ASSETS, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'id' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('تعذر فتح مكتبة الثيمات المحلية.'));
      request.onblocked = () => reject(new Error('أغلق نسخة التطبيق القديمة ثم أعد فتح مكتبة الثيمات.'));
    });
    return dbPromise;
  }

  async function storeGet(storeName, key) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('تعذر قراءة ملف الثيم.'));
    });
  }

  async function storeDeletePack(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_ASSETS, STORE_META], 'readwrite');
      const assets = tx.objectStore(STORE_ASSETS);
      const meta = tx.objectStore(STORE_META);
      const request = assets.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (String(cursor.value.key).startsWith(id + ':')) cursor.delete();
        cursor.continue();
      };
      meta.delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('تعذر حذف ملفات الثيم.'));
      tx.onabort = () => reject(tx.error || new Error('تم إلغاء حذف ملفات الثيم.'));
    });
  }

  async function storePack(id, entries, bytes) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_ASSETS, STORE_META], 'readwrite');
      const assets = tx.objectStore(STORE_ASSETS);
      for (const entry of entries) {
        assets.put({
          key: id + ':' + entry.file,
          packId: id,
          file: entry.file,
          blob: entry.blob,
          size: entry.blob.size,
          storedAt: Date.now(),
          version: PACK_VERSION
        });
      }
      tx.objectStore(STORE_META).put({
        id,
        version: PACK_VERSION,
        installedAt: Date.now(),
        bytes,
        assetCount: entries.length,
        files: entries.map(entry => entry.file)
      });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error || new Error('تعذر تثبيت ملفات الثيم محليًا.'));
      tx.onabort = () => reject(tx.error || new Error('لم يكتمل حفظ ملفات الثيم.'));
    });
  }

  function updateProgress(id, text, progress) {
    const status = document.querySelector('[data-theme-pack-status="' + id + '"]');
    const action = document.querySelector('[data-theme-pack-action="' + id + '"]');
    if (status) status.textContent = text;
    document.querySelectorAll('[data-home-theme-status="' + id + '"]').forEach(node => {
      node.textContent = text;
    });
    if (action) {
      action.setAttribute('aria-busy', progress >= 0 && progress < 100 ? 'true' : 'false');
      action.disabled = progress >= 0 && progress < 100;
      action.textContent = progress >= 0 && progress < 100 ? ('جارٍ التنزيل ' + progress + '٪') :
        (progress === 100 ? 'تطبيق الثيم' : 'تنزيل وحفظ على الجهاز');
    }
    dispatch('alwaha:theme-pack-progress', { id, text, progress });
  }

  async function downloadPack(id) {
    const pack = PACKS[id];
    if (!pack) throw new Error('الثيم المطلوب غير معروف.');
    const entries = [];
    let totalBytes = 0;
    const total = pack.assets.length;

    if (navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        const free = Number(estimate.quota || 0) - Number(estimate.usage || 0);
        if (free > 0 && free < 12 * 1024 * 1024) {
          throw new Error('مساحة الجهاز المتاحة قليلة. حرّر مساحة ثم أعد تنزيل الثيم.');
        }
      } catch (error) {
        if (error?.message?.includes('مساحة الجهاز')) throw error;
      }
    }
    try { await navigator.storage?.persist?.(); } catch {}

    for (let index = 0; index < total; index += 1) {
      const file = pack.assets[index];
      const url = new URL('./assets/backgrounds/' + file, document.baseURI).href;
      updateProgress(id, 'تنزيل ' + (index + 1) + ' من ' + total, Math.round((index / total) * 92));
      const response = await fetch(url, { method: 'GET', cache: 'force-cache', credentials: 'same-origin' });
      if (!response.ok) throw new Error('تعذر تنزيل ملف ' + file + ' (' + response.status + ').');
      const blob = await response.blob();
      if (!blob.size || blob.size > MAX_ASSET_BYTES || !/^image\//i.test(blob.type || '')) {
        throw new Error('ملف صورة غير صالح أو أكبر من الحد المسموح: ' + file);
      }
      totalBytes += blob.size;
      if (totalBytes > MAX_PACK_BYTES) throw new Error('حجم حزمة الثيم تجاوز حد التخزين الآمن.');
      entries.push({ file, blob });
      updateProgress(id, 'تم تنزيل ' + (index + 1) + ' من ' + total, Math.round(((index + 1) / total) * 92));
    }
    await storePack(id, entries, totalBytes);
    updateProgress(id, 'تم حفظ الثيم محليًا (' + (totalBytes / 1024).toFixed(0) + ' كيلوبايت)', 100);
    return { id, bytes: totalBytes, assetCount: entries.length };
  }

  async function getInstalled(id) {
    const meta = await storeGet(STORE_META, id);
    if (!meta || meta.version !== PACK_VERSION) return null;
    return meta;
  }

  async function getPackBlob(id, file) {
    const entry = await storeGet(STORE_ASSETS, id + ':' + file);
    return entry?.version === PACK_VERSION ? entry.blob : null;
  }

  async function applyWallpaper(id, file = '') {
    const pack = PACKS[id];
    if (!pack) return false;
    const chosenFile = file || pack.primary;
    const blob = await getPackBlob(id, chosenFile);
    if (!blob) return false;
    const key = id + ':' + chosenFile;
    let objectUrl = objectUrls.get(key);
    if (!objectUrl) {
      objectUrl = URL.createObjectURL(blob);
      objectUrls.set(key, objectUrl);
    }
    const backdrop = document.getElementById('alwaha-theme-backdrop');
    if (!backdrop) return false;
    backdrop.classList.add('alwaha-theme-backdrop-active');
    backdrop.dataset.theme = id;
    const overlay = id === 'oasis' ? 'linear-gradient(135deg,rgba(4,29,58,.24),rgba(4,20,48,.36))' :
      id === 'abyss' ? 'linear-gradient(135deg,rgba(2,20,47,.40),rgba(7,13,43,.50))' :
      'linear-gradient(135deg,rgba(3,8,31,.48),rgba(12,7,38,.48))';
    const atlas = chosenFile === 'home-theme-wallpaper-atlas.webp';
    const wallpaperPosition = id === 'default' ? '0%' : id === 'oasis' ? '50%' : '100%';
    backdrop.style.setProperty('background-image', overlay + ',url("' + objectUrl + '")', 'important');
    backdrop.style.setProperty('background-position', atlas ? 'center center,center ' + wallpaperPosition : 'center center,center center', 'important');
    backdrop.style.setProperty('background-size', atlas ? 'cover,100% 300%' : 'cover,cover', 'important');
    backdrop.style.setProperty('background-repeat', 'no-repeat,no-repeat', 'important');
    backdrop.dataset.wallpaperAtlas = atlas ? 'true' : 'false';
    activeSeasonFile = file || '';
    safeStorageSet('alwaha_theme_season', file || '');
    document.body.dataset.alwahaThemeWallpaper = chosenFile;
    return true;
  }

  async function activateFromPicker(id) {
    if (!PACKS[id]) return false;
    if (installPromise) {
      toast('هناك تنزيل ثيم جارٍ بالفعل.', 'info');
      return false;
    }
    try {
      let meta = await getInstalled(id);
      if (!meta) {
        installPromise = downloadPack(id);
        updateProgress(id, 'تهيئة التنزيل…', 0);
        meta = await installPromise;
      }
      safeStorageSet('alwaha_theme_season', '');
      if (typeof window.changeAppTheme === 'function') window.changeAppTheme(id, false);
      await applyWallpaper(id);
      updateCards();
      renderSeasonalCards();
      toast('تم تثبيت وتفعيل ' + PACKS[id].name + ' على هذا الجهاز.', 'success');
      return true;
    } catch (error) {
      updateProgress(id, 'لم يكتمل التنزيل — ' + String(error?.message || error), -1);
      toast(String(error?.message || 'تعذر تثبيت الثيم.'), 'error');
      return false;
    } finally {
      installPromise = null;
      updateCards();
    }
  }

  async function previewSeason(file) {
    const id = safeStorageGet('alwaha_theme', 'default');
    const pack = PACKS[id] || PACKS.default;
    if (!Object.values(SEASONS).some(season => season.file === file)) return false;
    const ok = await applyWallpaper(pack.id, file);
    if (!ok) {
      toast('نزّل الثيم الحالي أولًا حتى تحفظ الصور الموسمية وتستخدمها دون إنترنت.', 'info');
      return false;
    }
    const season = Object.values(SEASONS).find(item => item.file === file);
    toast('تم عرض خلفية ' + (season?.label || 'الموسم') + ' محليًا.', 'success');
    return true;
  }

  async function removePack(id) {
    const meta = await getInstalled(id);
    if (!meta) return false;
    const active = safeStorageGet('alwaha_theme', 'default');
    if (active === id) {
      if (id !== 'default' && await getInstalled('default')) {
        safeStorageSet('alwaha_theme_season', '');
        window.changeAppTheme?.('default', false);
        await applyWallpaper('default');
      } else {
        safeStorageSet('alwaha_theme_season', '');
        document.getElementById('alwaha-theme-backdrop')?.classList.remove('alwaha-theme-backdrop-active');
        document.getElementById('alwaha-theme-backdrop')?.style.removeProperty('background-image');
        window.changeAppTheme?.('default', false);
      }
    }
    await storeDeletePack(id);
    for (const [key, url] of objectUrls.entries()) {
      if (key.startsWith(id + ':')) {
        URL.revokeObjectURL(url);
        objectUrls.delete(key);
      }
    }
    updateCards();
    toast('تم حذف ملفات ' + PACKS[id].name + ' من مساحة الثيمات على الجهاز.', 'success');
    return true;
  }

  async function updateCards() {
    for (const id of Object.keys(PACKS)) {
      const meta = await getInstalled(id).catch(() => null);
      const status = document.querySelector('[data-theme-pack-status="' + id + '"]');
      const action = document.querySelector('[data-theme-pack-action="' + id + '"]');
      const remove = document.querySelector('[data-theme-pack-remove="' + id + '"]');
      const active = safeStorageGet('alwaha_theme', 'default') === id;
      if (status) status.textContent = meta ?
        ('مثبّت محليًا • ' + (Number(meta.bytes || 0) / 1024).toFixed(0) + ' كيلوبايت') : 'غير منزّل على الجهاز';
      if (action) {
        action.disabled = !!installPromise;
        action.textContent = meta ? (active ? 'الثيم النشط' : 'تطبيق الثيم') : 'تنزيل وحفظ على الجهاز';
      }
      if (remove) {
        remove.disabled = !meta;
        remove.textContent = 'حذف الملفات';
      }
      document.querySelectorAll('[data-home-theme-status="' + id + '"]').forEach(node => {
        node.textContent = meta ? 'مثبّت على الجهاز' : 'اضغط للتنزيل';
      });
    }
  }

  function renderSeasonalCards() {
    const active = safeStorageGet('alwaha_theme', 'default');
    document.querySelectorAll('[data-season-file]').forEach(button => {
      button.setAttribute('aria-pressed', button.dataset.seasonFile === activeSeasonFile ? 'true' : 'false');
    });
    const label = document.getElementById('alwaha-season-active');
    if (label) label.textContent = activeSeasonFile ? (Object.values(SEASONS).find(x => x.file === activeSeasonFile)?.label || '') : (PACKS[active]?.name || 'الخلفية الأساسية');
  }

  function bindControls() {
    if (document.documentElement.dataset.alwahaThemePackBound === '1') return;
    document.documentElement.dataset.alwahaThemePackBound = '1';
    document.addEventListener('click', event => {
      const action = event.target?.closest?.('[data-theme-pack-action]');
      if (action) {
        event.preventDefault();
        void activateFromPicker(action.dataset.themePackAction);
        return;
      }
      const remove = event.target?.closest?.('[data-theme-pack-remove]');
      if (remove) {
        event.preventDefault();
        void removePack(remove.dataset.themePackRemove).catch(error => toast(error?.message || 'تعذر حذف الثيم.', 'error'));
        return;
      }
      const season = event.target?.closest?.('[data-season-file]');
      if (season) {
        event.preventDefault();
        void previewSeason(season.dataset.seasonFile);
      }
    });
    window.addEventListener('alwaha:themechange', event => {
      const id = event.detail?.theme;
      if (!PACKS[id]) return;
      const savedSeason = safeStorageGet('alwaha_theme_season', '');
      const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
      void getInstalled(id).then(meta => meta ? applyWallpaper(id, seasonFile) : null).catch(() => {});
      activeSeasonFile = '';
      renderSeasonalCards();
      updateCards();
    });
  }

  async function restore() {
    bindControls();
    updateCards();
    const id = safeStorageGet('alwaha_theme', 'default');
    if (PACKS[id]) {
      const meta = await getInstalled(id).catch(() => null);
      const savedSeason = safeStorageGet('alwaha_theme_season', '');
      const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
      if (meta) await applyWallpaper(id, seasonFile);
    }
    renderSeasonalCards();
  }

  window.AlwahaThemePacks = Object.freeze({
    packs: PACKS,
    seasons: SEASONS,
    installAndApply: activateFromPicker,
    activateFromPicker,
    previewSeason,
    removePack,
    getInstalled,
    applyWallpaper,
    updateCards,
    cycleTheme: async () => {
      const order = ['default', 'oasis', 'abyss'];
      const current = safeStorageGet('alwaha_theme', 'default');
      const next = order[(Math.max(0, order.indexOf(current)) + 1) % order.length];
      return await activateFromPicker(next);
    },
    restore
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { void restore(); }, { once: true });
  } else {
    void restore();
  }
})();