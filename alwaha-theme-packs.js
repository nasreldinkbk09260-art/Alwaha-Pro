(() => {
  'use strict';

  const DB_NAME = 'alwaha-theme-packs-v1';
  const DB_VERSION = 1;
  const STORE_ASSETS = 'assets';
  const STORE_META = 'meta';
  const MAX_ASSET_BYTES = 3 * 1024 * 1024;
  const MAX_PACK_BYTES = 10 * 1024 * 1024;
  const PACK_VERSION = '3.0.4-four-theme-library-20261218-v5';
  const SEASONS = {
    waterfall: { file: 'bg-underwater.webp', label: 'الشلالات' },
    aurora: { file: 'bg-aurora.webp', label: 'الشفق' },
    summer: { file: 'bg-summer.webp', label: 'الصيف' },
    winter: { file: 'bg-winter.webp', label: 'الشتاء' },
    autumn: { file: 'bg-autumn.webp', label: 'الخريف' },
    spring: { file: 'bg-spring.webp', label: 'الربيع' }
  };
  // The built-in default is deliberately not a downloadable pack.
  // Only these three optional visual worlds are installed into local IndexedDB.
  const SCENERY_ASSETS = ['bg-nebula.webp', 'bg-aurora.webp', 'bg-underwater.webp', 'bg-spring.webp', 'bg-summer.webp', 'bg-autumn.webp', 'bg-winter.webp'];
  const PACKS = {
    glow: {
      id: 'glow', name: 'وهج الواحة', emoji: '✨',
      description: 'مدينة مضيئة على بحيرة ليلية، أزهار وردية وانعكاسات زرقاء.',
      primary: 'theme-glow.webp', hero: 'theme-glow-hero.webp',
      assets: ['theme-glow.webp', 'theme-glow-hero.webp', ...SCENERY_ASSETS]
    },
    oasis: {
      id: 'oasis', name: 'حدائق الواحة', emoji: '🌸',
      description: 'جبال مكسوة بالثلوج وشلالات وبحيرة وحدائق زهرية.',
      primary: 'theme-oasis.webp', hero: 'theme-oasis-hero.webp',
      assets: ['theme-oasis.webp', 'theme-oasis-hero.webp', ...SCENERY_ASSETS]
    },
    abyss: {
      id: 'abyss', name: 'العالم البلوري', emoji: '💎',
      description: 'شلال متدفق وجبال زرقاء ومياه فيروزية وطبقات زجاجية.',
      primary: 'theme-abyss.webp', hero: 'theme-abyss-hero.webp',
      assets: ['theme-abyss.webp', 'theme-abyss-hero.webp', ...SCENERY_ASSETS]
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
    const action = document.querySelector('[data-theme-pack-download="' + id + '"]');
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
      const assetRoot = file.startsWith('theme-') ? './assets/themes/' : './assets/backgrounds/';
      const url = new URL(assetRoot + file, document.baseURI).href;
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

  function getObjectUrlFor(id, file, blob) {
    const key = id + ':' + file;
    let url = objectUrls.get(key);
    if (!url) {
      url = URL.createObjectURL(blob);
      objectUrls.set(key, url);
    }
    return url;
  }

  async function applyWallpaper(id, file = '') {
    const backdrop = document.getElementById('alwaha-theme-backdrop');
    if (!backdrop) return false;
    const root = document.documentElement;
    if (id === 'default') {
      if (file) {
        const season = Object.values(SEASONS).find(item => item.file === file);
        if (!season) return false;
        const response = await fetch(new URL('./assets/backgrounds/' + file, document.baseURI).href, {
          method: 'GET', cache: 'force-cache', credentials: 'same-origin'
        });
        if (!response.ok) return false;
        const blob = await response.blob();
        if (!blob.size || !/^image\\//i.test(blob.type || '')) return false;
        const wallpaperUrl = getObjectUrlFor('default', file, blob);
        backdrop.classList.add('alwaha-theme-backdrop-active');
        backdrop.style.setProperty('background-image', 'linear-gradient(135deg,rgba(3,12,35,.28),rgba(6,16,42,.30)),url("' + wallpaperUrl + '")', 'important');
        backdrop.style.setProperty('background-position', 'center center,center center', 'important');
        backdrop.style.setProperty('background-size', 'cover,cover', 'important');
        backdrop.style.setProperty('background-repeat', 'no-repeat,no-repeat', 'important');
        root.style.removeProperty('--wa-theme-hero-image');
        root.style.removeProperty('--wa-theme-hero-position');
        document.body.dataset.alwahaThemeWallpaper = file;
        activeSeasonFile = file;
        safeStorageSet('alwaha_theme_season', file);
        return true;
      }
      backdrop.classList.remove('alwaha-theme-backdrop-active');
      backdrop.style.removeProperty('background-image');
      backdrop.style.removeProperty('background-size');
      backdrop.style.removeProperty('background-position');
      backdrop.style.removeProperty('background-repeat');
      root.style.removeProperty('--wa-theme-hero-image');
      root.style.removeProperty('--wa-theme-hero-position');
      delete document.body.dataset.alwahaThemeWallpaper;
      activeSeasonFile = '';
      safeStorageSet('alwaha_theme_season', '');
      return true;
    }

    const pack = PACKS[id];
    if (!pack) return false;
    const chosenFile = file || pack.primary;
    const blob = await getPackBlob(id, chosenFile);
    if (!blob) return false;
    const wallpaperUrl = getObjectUrlFor(id, chosenFile, blob);
    const heroBlob = await getPackBlob(id, pack.hero || chosenFile);
    const heroUrl = heroBlob ? getObjectUrlFor(id, pack.hero || chosenFile, heroBlob) : wallpaperUrl;
    const yPosition = id === 'glow' ? 'center 58%' : id === 'oasis' ? 'center 50%' : 'center 42%';
    backdrop.classList.add('alwaha-theme-backdrop-active');
    backdrop.dataset.theme = id;
    const overlay = id === 'oasis' ? 'linear-gradient(135deg,rgba(4,29,58,.10),rgba(4,20,48,.20))' :
      id === 'abyss' ? 'linear-gradient(135deg,rgba(2,20,47,.25),rgba(7,13,43,.35))' :
      'linear-gradient(135deg,rgba(3,8,31,.28),rgba(12,7,38,.32))';
    backdrop.style.setProperty('background-image', overlay + ',url("' + wallpaperUrl + '")', 'important');
    backdrop.style.setProperty('background-position', 'center center,center center', 'important');
    backdrop.style.setProperty('background-size', 'cover,cover', 'important');
    backdrop.style.setProperty('background-repeat', 'no-repeat,no-repeat', 'important');
    root.style.setProperty('--wa-theme-hero-image', 'url("' + heroUrl + '")');
    root.style.setProperty('--wa-theme-hero-position', yPosition);
    activeSeasonFile = file || '';
    safeStorageSet('alwaha_theme_season', file || '');
    document.body.dataset.alwahaThemeWallpaper = chosenFile;
    return true;
  }

  async function activateFromPicker(id) {
    if (id === 'default') {
      safeStorageSet('alwaha_theme_season', '');
      if (typeof window.changeAppTheme === 'function') window.changeAppTheme('default', false);
      await applyWallpaper('default');
      updateCards();
      renderSeasonalCards();
      toast('تمت العودة إلى واجهة Alwaha-Pro الافتراضية. لم يتم تنزيل أو حذف أي ملف.', 'success');
      return true;
    }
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
      if (!await applyWallpaper(id)) throw new Error('تم تنزيل الحزمة لكن تعذر تطبيق خلفيتها المحلية.');
      updateCards();
      renderSeasonalCards();
      toast('تم تنزيل ' + PACKS[id].name + ' وتفعيله محلياً على هذا الجهاز.', 'success');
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
    if (!Object.values(SEASONS).some(season => season.file === file)) return false;
    if (id === 'default') {
      const ok = await applyWallpaper('default', file);
      if (!ok) {
        toast('تعذر عرض المشهد المحلي. أعد المحاولة بعد تحديث ملفات التطبيق.', 'error');
        return false;
      }
      const season = Object.values(SEASONS).find(item => item.file === file);
      toast('تم عرض ' + (season?.label || 'المشهد') + ' على الواجهة الافتراضية دون تنزيل ثيم.', 'success');
      return true;
    }
    const meta = await getInstalled(id).catch(() => null);
    if (!meta) {
      toast('نزّل الثيم النشط أولاً لاستخدام المشاهد محلياً.', 'info');
      return false;
    }
    const ok = await applyWallpaper(id, file);
    if (!ok) {
      toast('هذا المشهد غير موجود في الحزمة المحلية الحالية.', 'error');
      return false;
    }
    const season = Object.values(SEASONS).find(item => item.file === file);
    toast('تم عرض ' + (season?.label || 'المشهد') + ' محلياً.', 'success');
    return true;
  }

  async function removePack(id) {
    const meta = await getInstalled(id);
    if (!meta) return false;
    const active = safeStorageGet('alwaha_theme', 'default');
    if (active === id) {
      safeStorageSet('alwaha_theme_season', '');
      window.changeAppTheme?.('default', false);
      await applyWallpaper('default');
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
    const activeId = safeStorageGet('alwaha_theme', 'default');
    const defaultCard = document.querySelector('[data-theme-pack-card="default"]');
    if (defaultCard) {
      const defaultButton = defaultCard.querySelector('[data-theme-choice="default"]');
      const defaultState = defaultCard.querySelector('.theme-choice-state');
      if (defaultButton) defaultButton.setAttribute('aria-pressed', activeId === 'default' ? 'true' : 'false');
      if (defaultState) defaultState.textContent = activeId === 'default' ? 'المظهر النشط' : 'متاح دائماً';
    }
    for (const id of Object.keys(PACKS)) {
      const meta = await getInstalled(id).catch(() => null);
      const status = document.querySelector('[data-theme-pack-status="' + id + '"]');
      const action = document.querySelector('[data-theme-pack-download="' + id + '"]');
      const remove = document.querySelector('[data-theme-pack-remove="' + id + '"]');
      const choice = document.querySelector('[data-theme-choice="' + id + '"]');
      const preview = document.querySelector('[data-theme-preview="' + id + '"]');
      const active = activeId === id;
      if (status) status.textContent = meta ?
        ('محفوظ على هذا الجهاز • ' + (Number(meta.bytes || 0) / 1024).toFixed(0) + ' كيلوبايت') : 'غير منزّل — التنزيل مطلوب مرة واحدة';
      if (action) {
        action.disabled = !!installPromise;
        action.textContent = meta ? (active ? 'الثيم النشط' : 'تطبيق الثيم') : 'تنزيل الثيم وحفظه محلياً';
      }
      if (choice) {
        choice.setAttribute('aria-pressed', active ? 'true' : 'false');
        const state = choice.querySelector('.theme-choice-state');
        if (state) state.textContent = active ? 'المظهر النشط' : (meta ? 'مثبّت — جاهز للتطبيق' : 'يتطلب التنزيل أولاً');
      }
      if (preview) {
        if (meta) {
          const previewBlob = await getPackBlob(id, PACKS[id].primary).catch(() => null);
          if (previewBlob) {
            const previewUrl = getObjectUrlFor(id, PACKS[id].primary, previewBlob);
            preview.style.backgroundImage = 'linear-gradient(145deg,rgba(2,10,27,.10),rgba(2,10,27,.38)),url("' + previewUrl + '")';
            preview.hidden = false;
          } else {
            preview.style.removeProperty('background-image');
            preview.hidden = true;
          }
        } else {
          preview.style.removeProperty('background-image');
          preview.hidden = true;
        }
      }
      if (remove) {
        remove.disabled = !meta || !!installPromise;
        remove.textContent = active ? 'حذف والعودة للافتراضي' : 'حذف الملفات';
      }
      document.querySelectorAll('[data-home-theme-status="' + id + '"]').forEach(node => {
        node.textContent = meta ? (active ? 'المظهر النشط' : 'مثبّت على الجهاز') : 'اضغط للتنزيل';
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
      const action = event.target?.closest?.('[data-theme-pack-action], [data-theme-pack-download]');
      if (action) {
        event.preventDefault();
        void activateFromPicker(action.dataset.themePackAction || action.dataset.themePackDownload);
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
      const id = event.detail?.theme || 'default';
      if (id === 'default') {
        const savedSeason = safeStorageGet('alwaha_theme_season', '');
        const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
        void applyWallpaper('default', seasonFile);
        activeSeasonFile = seasonFile;
      } else if (PACKS[id]) {
        const savedSeason = safeStorageGet('alwaha_theme_season', '');
        const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
        void getInstalled(id).then(meta => {
          if (meta) return applyWallpaper(id, seasonFile);
          window.changeAppTheme?.('default', false);
          toast('الحزمة المحلية لهذا الثيم غير موجودة. عدنا إلى المظهر الافتراضي؛ نزّل الثيم مجدداً لاستخدامه.', 'info');
          return false;
        }).catch(() => {});
      }
      renderSeasonalCards();
      updateCards();
    });
  }

  async function restore() {
    bindControls();
    updateCards();
    const id = safeStorageGet('alwaha_theme', 'default');
    if (id === 'default') {
      const savedSeason = safeStorageGet('alwaha_theme_season', '');
      const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
      await applyWallpaper('default', seasonFile);
      window.changeAppTheme?.('default', false);
    } else if (PACKS[id]) {
      const meta = await getInstalled(id).catch(() => null);
      const savedSeason = safeStorageGet('alwaha_theme_season', '');
      const seasonFile = Object.values(SEASONS).some(season => season.file === savedSeason) ? savedSeason : '';
      if (meta) {
        window.changeAppTheme?.(id, false);
        await applyWallpaper(id, seasonFile);
      } else {
        window.changeAppTheme?.('default', false);
        await applyWallpaper('default');
        toast('تمت العودة إلى الواجهة الافتراضية لأن ملفات الثيم السابق غير موجودة على هذا الجهاز. يمكنك تنزيله مجدداً.', 'info');
      }
    } else {
      window.changeAppTheme?.('default', false);
      await applyWallpaper('default');
    }
    renderSeasonalCards();
    updateCards();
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
      const current = safeStorageGet('alwaha_theme', 'default');
      const order = ['default', 'glow', 'oasis', 'abyss'];
      const start = Math.max(0, order.indexOf(current));
      for (let offset = 1; offset <= order.length; offset += 1) {
        const next = order[(start + offset) % order.length];
        if (next === 'default') return await activateFromPicker('default');
        const meta = await getInstalled(next).catch(() => null);
        if (meta) return await activateFromPicker(next);
      }
      toast('نزّل أحد الثيمات الثلاثة من مكتبة المظاهر أولاً.', 'info');
      window.openAlwahaThemeLibrary?.();
      return false;
    },
    restore
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { void restore(); }, { once: true });
  } else {
    void restore();
  }
})();