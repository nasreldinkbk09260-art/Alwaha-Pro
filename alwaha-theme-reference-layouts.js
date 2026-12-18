(() => {
  'use strict';

  const OPTIONAL_THEMES = new Set(['glow', 'oasis', 'abyss']);
  const THEME_LAYOUT_CLASSES = ['alwaha-layout-glow', 'alwaha-layout-oasis', 'alwaha-layout-abyss'];
  let syncQueued = false;

  function activeTheme() {
    const saved = (() => { try { return localStorage.getItem('alwaha_theme') || 'default'; } catch { return 'default'; } })();
    const bodyTheme = document.body?.dataset?.alwahaTheme;
    const value = String(bodyTheme || saved || 'default').toLowerCase();
    return value === 'default' || OPTIONAL_THEMES.has(value) ? value : 'default';
  }

  function sync() {
    if (!document.body) return;
    const id = activeTheme();
    document.body.dataset.alwahaVisualLayout = id;
    document.body.classList.remove(...THEME_LAYOUT_CLASSES);
    if (OPTIONAL_THEMES.has(id)) document.body.classList.add('alwaha-layout-' + id);

    const navBadge = document.getElementById('notification-badge-nav');
    const headerBadge = document.getElementById('alwaha-home-notification-badge');
    const dashboardCount = document.getElementById('alwaha-home-dashboard-count');
    const raw = navBadge?.textContent?.trim() || '';
    const count = /^\d+$/.test(raw) ? String(Math.min(99, Number(raw))) : '';
    if (headerBadge) {
      headerBadge.textContent = count;
      headerBadge.hidden = !count || navBadge?.style?.display === 'none';
    }
    if (dashboardCount) dashboardCount.textContent = count || '0';

    const networkState = document.getElementById('alwaha-home-network-state');
    if (networkState) {
      const online = navigator.onLine !== false;
      networkState.textContent = online ? 'متصل بالواحة' : 'وضع عدم الاتصال';
      networkState.dataset.online = online ? 'true' : 'false';
    }

    document.querySelectorAll('[data-theme-choice]').forEach(button => {
      const selected = button.dataset.themeChoice === id;
      if (button.getAttribute('aria-pressed') !== (selected ? 'true' : 'false')) button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const state = button.querySelector('.theme-choice-state');
      if (state && button.dataset.themeChoice === 'default') state.textContent = selected ? 'المظهر النشط' : 'متاح دائماً';
    });
  }

  function scheduleSync() {
    if (syncQueued) return;
    syncQueued = true;
    queueMicrotask(() => {
      syncQueued = false;
      sync();
    });
  }

  function focusHomePostComposer() {
    const field = document.getElementById('home-post-textarea');
    if (!field) return false;
    field.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try { field.focus({ preventScroll: true }); } catch { field.focus(); }
    return true;
  }

  function openAlwahaHomeSearch() {
    if (typeof window.showSection === 'function') {
      window.showSection('chat-section', document.querySelector('.chat'));
    }
    if (typeof window.expandChatSubWindow === 'function') {
      window.expandChatSubWindow('all-users');
    } else {
      const lobby = document.getElementById('chat-main-lobby-wrapper');
      const allUsers = document.getElementById('all-users-tab');
      const recent = document.getElementById('recent-tab');
      const friends = document.getElementById('friends-tab');
      if (lobby) lobby.style.display = 'none';
      if (recent) recent.style.display = 'none';
      if (friends) friends.style.display = 'none';
      if (allUsers) allUsers.style.display = 'block';
    }
    const field = document.getElementById('chat-search-users-input');
    if (field) {
      field.scrollIntoView({ behavior: 'smooth', block: 'center' });
      try { field.focus({ preventScroll: true }); } catch { field.focus(); }
    }
    return !!field;
  }

  function openAlwahaThemeLibrary() {
    if (typeof window.openSubProfileView === 'function') window.openSubProfileView('sub-prof-settings');
    const library = document.getElementById('alwaha-theme-library');
    library?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return !!library;
  }

  function setThemePreference(theme) {
    const next = OPTIONAL_THEMES.has(theme) ? theme : 'default';
    if (next === 'default') {
      window.changeAppTheme?.('default', false);
      void window.AlwahaThemePacks?.applyWallpaper?.('default');
      scheduleSync();
      return true;
    }
    const installed = window.AlwahaThemePacks?.getInstalled;
    if (typeof installed !== 'function') return false;
    void installed(next).then(meta => {
      if (meta) {
        window.changeAppTheme?.(next, false);
        return window.AlwahaThemePacks?.applyWallpaper?.(next);
      }
      return window.AlwahaThemePacks?.activateFromPicker?.(next);
    }).then(scheduleSync).catch(error => console.warn('[Alwaha Theme Layout] Unable to activate theme:', error));
    return true;
  }

  window.focusHomePostComposer = focusHomePostComposer;
  window.openAlwahaHomeSearch = openAlwahaHomeSearch;
  window.openAlwahaThemeLibrary = openAlwahaThemeLibrary;
  window.setAlwahaVisualTheme = setThemePreference;
  window.AlwahaThemeReferenceLayouts = Object.freeze({
    optionalThemes: ['glow', 'oasis', 'abyss'],
    defaultTheme: 'default',
    sync,
    focusHomePostComposer,
    openAlwahaHomeSearch,
    openAlwahaThemeLibrary
  });

  window.addEventListener('alwaha:themechange', scheduleSync);
  window.addEventListener('online', scheduleSync);
  window.addEventListener('offline', scheduleSync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(); });
  document.addEventListener('DOMContentLoaded', sync, { once: true });
  if (document.readyState !== 'loading') sync();
  const badgeObserverTarget = document.getElementById('notification-badge-nav');
  if (badgeObserverTarget && typeof MutationObserver === 'function') {
    const observer = new MutationObserver(scheduleSync);
    observer.observe(badgeObserverTarget, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['style', 'class'] });
  }
})();