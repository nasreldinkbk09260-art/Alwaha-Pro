import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

(() => {
  const OPT_IN_KEY = 'alwaha_push_opt_in';
  const OPT_OUT_KEY = 'alwaha_push_user_disabled_v1';
  const FIRST_LAUNCH_PROMPT_KEY = 'alwaha_push_permission_prompted_v1';
  const DEVICE_KEY = 'alwaha_push_device_id';
  const MESSAGE_CHANNEL = 'alwaha-messages';
  const CALL_CHANNEL = 'alwaha-calls';
  let listenersReady = false;
  let registering = null;
  let currentToken = '';
  let currentUserId = '';
  let tokenResolver = null;
  let tokenRejecter = null;
  let lastNotificationAction = '';

  const isConfigured = () => window.__ALWAHA_PUSH_READY__ === true;
  const isAndroid = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  const isOptedIn = () => {
    try { return localStorage.getItem(OPT_IN_KEY) === 'true'; } catch { return false; }
  };
  const isOptedOut = () => {
    try { return localStorage.getItem(OPT_OUT_KEY) === 'true'; } catch { return false; }
  };
  const getClient = () => window.__alwahaSupabaseClient || null;
  const getDeviceId = () => {
    try {
      let id = localStorage.getItem(DEVICE_KEY);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch {
      return '';
    }
  };
  const showMessage = (message, type = 'info') => {
    if (typeof window.triggerToastNotification === 'function') {
      window.triggerToastNotification(message, type);
      return;
    }
    const status = document.getElementById('profile-push-status');
    if (status) status.textContent = message;
  };
  const setUi = ({ enabled = isOptedIn(), status = '' } = {}) => {
    const button = document.getElementById('profile-push-toggle');
    const label = document.querySelector('[data-push-toggle-label]');
    const statusNode = document.getElementById('profile-push-status');
    if (label) label.textContent = enabled ? 'إيقاف إشعارات هذا الجهاز' : 'تفعيل إشعارات هذا الجهاز';
    if (statusNode && status) statusNode.textContent = status;
    if (!button) return;
    button.disabled = !isConfigured() || !isAndroid();
    button.style.opacity = button.disabled ? '.55' : '1';
    button.setAttribute('aria-pressed', String(enabled));
    button.title = !isConfigured()
      ? 'إعداد Firebase وخدمة Push لم يكتمل بعد.'
      : !isAndroid() ? 'الإشعارات الأصلية مفعلة حالياً لأندرويد فقط.' : '';
  };
  const getCurrentUser = async () => {
    const client = getClient();
    if (!client) return null;
    const { data, error } = await client.auth.getUser();
    if (error || !data?.user || data.user.is_anonymous) return null;
    return data.user;
  };

  async function waitForRegistration(timeoutMs = 20000) {
    if (currentToken) return currentToken;
    return await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (tokenResolver === resolve) {
          tokenResolver = null;
          tokenRejecter = null;
        }
        reject(new Error('انتهت مهلة تسجيل الإشعارات من Firebase.'));
      }, timeoutMs);
      tokenResolver = value => {
        clearTimeout(timeout);
        tokenResolver = null;
        tokenRejecter = null;
        resolve(value);
      };
      tokenRejecter = error => {
        clearTimeout(timeout);
        tokenResolver = null;
        tokenRejecter = null;
        reject(error);
      };
    });
  }

  async function ensureListeners() {
    if (listenersReady) return;
    listenersReady = true;
    await PushNotifications.addListener('registration', async token => {
      currentToken = String(token?.value || '');
      if (tokenResolver && currentToken) tokenResolver(currentToken);
      if (isOptedIn() && currentToken && currentUserId) {
        void registerTokenForUser(currentToken, currentUserId).catch(error => {
          console.warn('[Alwaha Push] Token refresh registration failed:', error?.message || 'unavailable');
        });
      }
    });
    await PushNotifications.addListener('registrationError', error => {
      const message = String(error?.error || error?.message || 'تعذر تسجيل الإشعارات.');
      if (tokenRejecter) tokenRejecter(new Error(message));
      console.warn('[Alwaha Push] Native registration failed:', message.slice(0, 180));
    });
    await PushNotifications.addListener('pushNotificationReceived', notification => {
      const data = notification?.data || {};
      if (data.type === 'incoming_call') {
        window.dispatchEvent(new CustomEvent('alwaha:push-action', {
          detail: { type: 'incoming_call', eventId: String(data.event_id || '') }
        }));
      } else if (data.type === 'direct_message' || data.type === 'market_message' || data.type === 'friend_request') {
        window.dispatchEvent(new CustomEvent('alwaha:push-action', {
          detail: { type: String(data.type), eventId: String(data.event_id || '') }
        }));
      }
    });
    await PushNotifications.addListener('pushNotificationActionPerformed', action => {
      const data = action?.notification?.data || {};
      const type = String(data.type || '');
      const eventId = String(data.event_id || '');
      const dedupe = type + ':' + eventId;
      if (dedupe && dedupe === lastNotificationAction) return;
      lastNotificationAction = dedupe;
      window.dispatchEvent(new CustomEvent('alwaha:push-action', { detail: { type, eventId } }));
      // The persisted call invitation is restored by CallSignalingManager when the app
      // resumes/authenticates. FCM payloads deliberately contain no SDP or message body.
    });
  }

  async function ensureChannels() {
    try {
      await PushNotifications.createChannel({
        id: MESSAGE_CHANNEL,
        name: 'رسائل الواحة',
        description: 'تنبيهات الرسائل وطلبات الصداقة',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#8bf4ff',
        sound: 'alwaha_message_chime'
      });
      await PushNotifications.createChannel({
        id: CALL_CHANNEL,
        name: 'المكالمات الواردة',
        description: 'تنبيهات المكالمات الصوتية والمرئية الواردة',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: '#27ae78',
        sound: 'alwaha_notification_chime'
      });
    } catch (error) {
      // Older Android versions do not expose notification channels.
      console.info('[Alwaha Push] Channel setup is not available on this Android version.');
    }
  }

  async function registerTokenForUser(token, userId) {
    const client = getClient();
    const deviceId = getDeviceId();
    if (!client || !deviceId || !token || !userId) throw new Error('تعذر تحديد جلسة أو جهاز الإشعارات.');
    const { data, error } = await client.functions.invoke('push-devices', {
      body: {
        action: 'register',
        deviceId,
        platform: 'android',
        token,
        appVersion: '3.0.4'
      }
    });
    if (error || data?.error) {
      let detail = data?.error || error?.message || 'تعذر ربط جهاز الإشعارات.';
      try {
        const response = await error?.context?.json?.();
        if (response?.error) detail = response.error;
      } catch {}
      throw new Error(String(detail).slice(0, 200));
    }
    currentUserId = userId;
    return true;
  }

  async function revokeCurrentDevice() {
    const client = getClient();
    const deviceId = getDeviceId();
    if (client && deviceId && currentUserId) {
      try {
        const { error, data } = await client.functions.invoke('push-devices', {
          body: { action: 'revoke', deviceId }
        });
        if (error || data?.error) console.warn('[Alwaha Push] Device token revocation was not confirmed.');
      } catch (error) {
        console.warn('[Alwaha Push] Device revocation failed:', error?.message || 'unavailable');
      }
    }
    currentToken = '';
    currentUserId = '';
  }

  async function enable() {
    if (!isConfigured()) {
      showMessage('تفعيل الإشعارات ينتظر إعداد مشروع Firebase ودوال الخادم الآمنة.', 'info');
      setUi({ status: 'يلزم إكمال ربط Firebase وخدمة Push أولاً.' });
      return false;
    }
    if (!isAndroid()) {
      showMessage('الإشعارات الأصلية متاحة في هذه المرحلة على Android فقط.', 'info');
      return false;
    }
    const user = await getCurrentUser();
    if (!user) {
      showMessage('سجّل الدخول بحساب دائم قبل تفعيل إشعارات الجهاز.', 'info');
      return false;
    }
    if (registering) return registering;
    registering = (async () => {
      await ensureListeners();
      const permission = await PushNotifications.checkPermissions();
      let receive = permission?.receive || 'prompt';
      if (receive !== 'granted') {
        const requested = await PushNotifications.requestPermissions();
        receive = requested?.receive || 'denied';
      }
      if (receive !== 'granted') {
        setUi({ enabled: false, status: 'إذن الإشعارات مرفوض. اسمح به من إعدادات Android.' });
        showMessage('لم يتم تفعيل إشعارات الجهاز لأن الإذن غير ممنوح.', 'info');
        return false;
      }
      await ensureChannels();
      const tokenPromise = waitForRegistration();
      await PushNotifications.register();
      const token = await tokenPromise;
      await registerTokenForUser(token, user.id);
      localStorage.removeItem(OPT_OUT_KEY);
      localStorage.setItem(OPT_IN_KEY, 'true');
      setUi({ enabled: true, status: 'إشعارات هذا الجهاز مفعلة.' });
      showMessage('تم تفعيل إشعارات Alwaha-Pro على هذا الجهاز.', 'success');
      return true;
    })().catch(error => {
      localStorage.removeItem(OPT_IN_KEY);
      setUi({ enabled: false, status: 'تعذر تسجيل الجهاز. تحقق من إعداد Firebase والاتصال.' });
      showMessage('تعذر تفعيل الإشعارات: ' + String(error?.message || 'خطأ تسجيل').slice(0, 130), 'error');
      return false;
    }).finally(() => { registering = null; });
    return registering;
  }

  async function disable({ silent = false } = {}) {
    await revokeCurrentDevice();
    try { await PushNotifications.unregister(); } catch {}
    try { await PushNotifications.removeAllDeliveredNotifications(); } catch {}
    try {
      localStorage.setItem(OPT_OUT_KEY, 'true');
      localStorage.removeItem(OPT_IN_KEY);
    } catch {}
    setUi({ enabled: false, status: 'تم إيقاف إشعارات هذا الجهاز.' });
    if (!silent) showMessage('تم إيقاف إشعارات هذا الجهاز.', 'success');
    return true;
  }

  async function initializeOptIn() {
    const optedOut = isOptedOut();
    setUi({
      status: !isConfigured()
        ? 'إشعارات الخلفية غير مفعلة بعد؛ نحتاج إعداد Firebase والخادم.'
        : !isAndroid() ? 'إشعارات الجهاز متاحة حالياً على Android فقط.'
        : optedOut ? 'أوقفت إشعارات هذا الجهاز يدوياً. يمكنك إعادة تفعيلها من الملف الشخصي.'
        : isOptedIn() ? 'الإشعارات مفعلة لهذا الجهاز.' : 'سيطلب Android إذن الإشعارات عند أول تشغيل؛ ويمكن إيقافها لاحقاً.'
    });
    if (!isConfigured() || !isAndroid() || optedOut) return;
    try {
      await ensureListeners();
      let permission = await PushNotifications.checkPermissions();
      if (!isOptedIn() && permission?.receive !== 'granted') {
        let alreadyPrompted = false;
        try { alreadyPrompted = localStorage.getItem(FIRST_LAUNCH_PROMPT_KEY) === 'true'; } catch {}
        if (!alreadyPrompted) {
          try { localStorage.setItem(FIRST_LAUNCH_PROMPT_KEY, 'true'); } catch {}
          const requested = await PushNotifications.requestPermissions();
          permission = { ...permission, ...requested };
        }
      }
      if (permission?.receive === 'granted') {
        try { localStorage.setItem(OPT_IN_KEY, 'true'); } catch {}
        await ensureChannels();
        const tokenPromise = waitForRegistration(15000).catch(() => currentToken || '');
        await PushNotifications.register();
        const [token, user] = await Promise.all([tokenPromise, getCurrentUser()]);
        if (user) {
          currentUserId = user.id;
          if (token) await registerTokenForUser(token, user.id);
        }
        setUi({ enabled: true, status: 'الإشعارات مفعلة على هذا الجهاز. يمكنك إيقافها في أي وقت.' });
      } else {
        try { localStorage.removeItem(OPT_IN_KEY); } catch {}
        setUi({ enabled: false, status: 'لم يمنح Android إذن الإشعارات. يمكنك تفعيله لاحقاً من إعدادات الهاتف.' });
      }
    } catch (error) {
      console.info('[Alwaha Push] Startup registration deferred:', error?.message || 'unavailable');
    }
  }

  async function beforeSignOut() {
    if (!isOptedIn()) return;
    const client = getClient();
    if (client && getDeviceId() && currentUserId) {
      try {
        await client.functions.invoke('push-devices', { body: { action: 'revoke', deviceId: getDeviceId() } });
      } catch {}
    }
    try { await PushNotifications.unregister(); } catch {}
    try { await PushNotifications.removeAllDeliveredNotifications(); } catch {}
    try { localStorage.removeItem(OPT_IN_KEY); } catch {}
    currentToken = '';
    currentUserId = '';
    setUi({ enabled: false, status: 'تم إلغاء تسجيل الجهاز عند تسجيل الخروج.' });
  }

  function toggleFromProfile() {
    if (isOptedIn()) return disable();
    return enable();
  }

  window.AlwahaPushNotifications = Object.freeze({
    toggleFromProfile,
    enableFromUserGesture: enable,
    disable,
    beforeSignOut,
    isEnabled: isOptedIn
  });

  window.addEventListener('alwaha:core-ready', () => { void initializeOptIn(); }, { once: true });
  window.addEventListener('alwaha:auth-state', event => {
    const nextUserId = event?.detail?.userId || '';
    if (!nextUserId) {
      currentUserId = '';
      return;
    }
    if (currentUserId && currentUserId !== nextUserId) {
      void revokeCurrentDevice().finally(() => {
        currentUserId = nextUserId;
        if (isOptedIn() && currentToken && isConfigured() && isAndroid()) {
          void registerTokenForUser(currentToken, nextUserId).catch(error => console.warn('[Alwaha Push] Auth refresh registration failed:', error?.message || 'unavailable'));
        }
      });
      return;
    }
    currentUserId = nextUserId;
    if (isOptedOut()) return;
    if (isOptedIn() && currentToken && isConfigured() && isAndroid()) {
      void registerTokenForUser(currentToken, nextUserId).catch(error => console.warn('[Alwaha Push] Auth refresh registration failed:', error?.message || 'unavailable'));
    } else if (!isOptedIn() && isConfigured() && isAndroid()) {
      void initializeOptIn().catch(error => console.warn('[Alwaha Push] Sign-in push initialization failed:', error?.message || 'unavailable'));
    }
  });

  // The inline app may dispatch core-ready before the deferred bundle executes.
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    queueMicrotask(() => { void initializeOptIn(); });
  }
})();
