import { abortable } from './abortable';

export type OfflineStatus = 'unsupported' | 'not-installed' | 'ready' | 'update-waiting';

let registration: ServiceWorkerRegistration | undefined;
let watching = false;
let status: OfflineStatus = 'not-installed';
const subscribers = new Set<(status: OfflineStatus) => void>();
const observed = new WeakSet<ServiceWorkerRegistration>();

function supported(): boolean {
  return typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
}

function refresh() {
  const next = registration?.waiting
    ? 'update-waiting'
    : registration?.active?.state === 'activated'
      ? 'ready'
      : 'not-installed';
  if (status === next) return;
  status = next;
  for (const subscriber of subscribers) subscriber(status);
}

async function observeRegistration() {
  const found = await navigator.serviceWorker.getRegistration('/');
  if (!found || new URL(found.scope).pathname !== '/') return;
  registration = found;
  if (!observed.has(found)) {
    observed.add(found);
    const observeInstalling = () => found.installing?.addEventListener('statechange', refresh);
    found.addEventListener('updatefound', observeInstalling);
    found.active?.addEventListener('statechange', refresh);
    observeInstalling();
  }
  refresh();
}

function watch() {
  if (watching || !supported()) return;
  watching = true;
  const observe = () => void observeRegistration().catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', observe);
  window.addEventListener('career-studio:offline-change', observe);
  observe();
}

/** Synchronous snapshot. Subscription discovers an existing registration asynchronously. */
export function offlineStatus(): OfflineStatus {
  if (!supported()) return 'unsupported';
  watch();
  return status;
}

/** Calls back immediately and whenever the installation or waiting-update state changes. */
export function subscribe(listener: (status: OfflineStatus) => void): () => void {
  subscribers.add(listener);
  listener(offlineStatus());
  return () => subscribers.delete(listener);
}

/** Ask the waiting service worker to take control. Reload is a separate action. */
export async function applyUpdate(signal = AbortSignal.timeout(8_000)): Promise<boolean> {
  if (!supported()) return false;
  await abortable(observeRegistration(), signal);
  const waiting = registration?.waiting;
  if (!waiting) return false;

  const serviceWorkers = navigator.serviceWorker;
  let onControllerChange: (() => void) | undefined;
  const controlled = new Promise<boolean>((resolve) => {
    onControllerChange = () => {
      if (serviceWorkers.controller === waiting) resolve(true);
    };
    serviceWorkers.addEventListener('controllerchange', onControllerChange);
  });
  try {
    signal.throwIfAborted();
    waiting.postMessage({ type: 'APPLY_UPDATE' });
    return await abortable(controlled, signal);
  } finally {
    if (onControllerChange)
      serviceWorkers.removeEventListener('controllerchange', onControllerChange);
  }
}
