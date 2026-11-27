// Retained during the shared update-service migration for history.
import { writable } from 'svelte/store';

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const UPDATE_CHECK_TIMEOUT_MS = 15 * 1000;

export function isStandaloneApp(windowTarget = globalThis.window, navigatorTarget = globalThis.navigator) {
  return Boolean(windowTarget?.matchMedia?.('(display-mode: standalone)').matches || navigatorTarget?.standalone);
}

export function installPlatform(navigatorTarget = globalThis.navigator) {
  const userAgent = navigatorTarget?.userAgent ?? '';
  const platform = navigatorTarget?.platform ?? '';
  const appleMobile = /iPad|iPhone|iPod/i.test(userAgent)
    || (platform === 'MacIntel' && Number(navigatorTarget?.maxTouchPoints) > 1);
  return appleMobile ? 'apple-mobile' : 'other';
}

export function createPwaService({
  registerSW,
  windowTarget = globalThis.window,
  documentTarget = globalThis.document,
  navigatorTarget = globalThis.navigator,
  fetcher = globalThis.fetch,
  now = () => Date.now(),
  checkIntervalMs = HOUR,
  minimumCheckGapMs = MINUTE,
  updateCheckTimeoutMs = UPDATE_CHECK_TIMEOUT_MS
} = {}) {
  const initialState = {
    installed: isStandaloneApp(windowTarget, navigatorTarget),
    installAvailable: false,
    updateAvailable: false,
    updateStatus: 'idle',
    lastCheckedAt: null,
    error: null
  };
  const state = writable(initialState);
  let currentState = initialState;
  let registration;
  let serviceWorkerUrl;
  let applyServiceWorkerUpdate;
  let deferredInstallPrompt;
  let intervalId;
  let lastCheckStartedAt = 0;
  let checkingPromise;
  let started = false;

  const setState = (patch) => state.update((value) => {
    currentState = { ...value, ...patch };
    return currentState;
  });

  function withTimeout(promise, message) {
    const setTimer = windowTarget?.setTimeout?.bind(windowTarget) ?? globalThis.setTimeout;
    const clearTimer = windowTarget?.clearTimeout?.bind(windowTarget) ?? globalThis.clearTimeout;
    let timeoutId;
    const timeout = new Promise((resolve, reject) => {
      timeoutId = setTimer(() => reject(new Error(message)), updateCheckTimeoutMs);
    });
    return Promise.race([Promise.resolve(promise), timeout]).finally(() => clearTimer(timeoutId));
  }

  function markInstalled() {
    deferredInstallPrompt = null;
    setState({ installed: true, installAvailable: false });
  }

  function captureInstallPrompt(event) {
    event.preventDefault();
    deferredInstallPrompt = event;
    setState({ installAvailable: true });
  }

  async function waitForInstallation(worker) {
    if (!worker || worker.state === 'installed' || worker.state === 'redundant') return;
    await new Promise((resolve) => {
      const finish = () => { worker.removeEventListener('statechange', handleStateChange); resolve(); };
      const handleStateChange = () => {
        if (worker.state === 'installed' || worker.state === 'redundant') {
          if (timeout) windowTarget.clearTimeout(timeout);
          finish();
        }
      };
      const timeout = windowTarget?.setTimeout?.(finish, 5000);
      worker.addEventListener('statechange', handleStateChange);
    });
  }

  async function performUpdateCheck({ force = false, silent = false } = {}) {
    if (!registration || !serviceWorkerUrl) {
      if (!silent) setState({ updateStatus: 'unavailable', error: null });
      return 'unavailable';
    }
    if (registration.waiting || currentState.updateAvailable) {
      setState({ updateAvailable: true, updateStatus: 'ready', error: null });
      return 'ready';
    }
    if (navigatorTarget && navigatorTarget.onLine === false) {
      if (!silent) setState({ updateStatus: 'offline', error: null });
      return 'offline';
    }
    const checkedAt = now();
    if (!force && checkedAt - lastCheckStartedAt < minimumCheckGapMs) return 'skipped';
    lastCheckStartedAt = checkedAt;
    if (!silent) setState({ updateStatus: 'checking', error: null });

    try {
      const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
      const response = await withTimeout(fetcher(worker?.scriptURL ?? serviceWorkerUrl, {
        cache: 'no-store',
        headers: { cache: 'no-store', 'cache-control': 'no-cache' }
      }), 'The update check timed out.');
      if (!response?.ok) throw new Error(`Update check returned ${response?.status ?? 'no response'}.`);
      await withTimeout(registration.update(), 'The service-worker update timed out.');
      await waitForInstallation(registration.installing);
      const updateReady = Boolean(registration.waiting || currentState.updateAvailable);
      setState({ updateAvailable:updateReady, updateStatus:updateReady ? 'ready' : 'current', lastCheckedAt:now(), error:null });
      return updateReady ? 'ready' : 'current';
    } catch (error) {
      if (!silent) setState({ updateStatus: 'error', error });
      return 'error';
    }
  }

  function checkForUpdate(options = {}) {
    if (checkingPromise) {
      if (options.silent) return checkingPromise;
      setState({ updateStatus: 'checking', error: null });
      return checkingPromise.then((result) => {
        if (result === 'error') setState({ updateStatus: 'error' });
        else if (result === 'offline') setState({ updateStatus: 'offline' });
        else if (result === 'unavailable') setState({ updateStatus: 'unavailable' });
        return result;
      });
    }
    checkingPromise = performUpdateCheck(options).finally(() => (checkingPromise = null));
    return checkingPromise;
  }

  function checkWhenActive() {
    if (!documentTarget || documentTarget.visibilityState === 'visible') checkForUpdate({ silent: true });
  }

  function start({ onOfflineReady = () => {}, onUpdateReady = () => {}, onRegisterError = () => {} } = {}) {
    if (started || typeof registerSW !== 'function') return;
    started = true;
    windowTarget?.addEventListener?.('beforeinstallprompt', captureInstallPrompt);
    windowTarget?.addEventListener?.('appinstalled', markInstalled);
    windowTarget?.addEventListener?.('online', checkWhenActive);
    windowTarget?.addEventListener?.('pageshow', checkWhenActive);
    documentTarget?.addEventListener?.('visibilitychange', checkWhenActive);

    applyServiceWorkerUpdate = registerSW({
      immediate: true,
      onNeedRefresh() { setState({ updateAvailable:true, updateStatus:'ready', error:null }); onUpdateReady(); },
      onOfflineReady,
      onRegisteredSW(swUrl, swRegistration) {
        serviceWorkerUrl = swUrl;
        registration = swRegistration;
        if (registration?.waiting) {
          setState({ updateAvailable:true, updateStatus:'ready', error:null });
          onUpdateReady();
        } else {
          checkForUpdate({ force:true, silent:true });
        }
        if (registration && windowTarget?.setInterval) intervalId = windowTarget.setInterval(checkWhenActive, checkIntervalMs);
      },
      onRegisterError(error) { setState({ updateStatus:'error', error }); onRegisterError(error); }
    });
  }

  async function install() {
    if (currentState.installed) return { status:'installed' };
    if (!deferredInstallPrompt) return { status:'instructions', platform:installPlatform(navigatorTarget) };
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    setState({ installAvailable:false });
    if (choice?.outcome === 'accepted') markInstalled();
    return { status:choice?.outcome === 'accepted' ? 'installed' : 'dismissed' };
  }

  async function applyUpdate() { await applyServiceWorkerUpdate?.(true); }

  function stop() {
    if (intervalId) windowTarget?.clearInterval?.(intervalId);
    windowTarget?.removeEventListener?.('beforeinstallprompt', captureInstallPrompt);
    windowTarget?.removeEventListener?.('appinstalled', markInstalled);
    windowTarget?.removeEventListener?.('online', checkWhenActive);
    windowTarget?.removeEventListener?.('pageshow', checkWhenActive);
    documentTarget?.removeEventListener?.('visibilitychange', checkWhenActive);
    started = false;
  }

  return { subscribe:state.subscribe, start, stop, install, checkForUpdate, applyUpdate };
}
