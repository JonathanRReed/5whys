import { abortable } from '../abortable';
import { MODEL_CACHE_PREFIX } from '../local-db/models';
import { hostedModelsSupported } from './device';
import {
  MODEL_IDS,
  type ModelFile,
  type ModelId,
  type ModelManifest,
  parseManifest,
  sha256,
} from './manifest';

export { type HostedModelSupport, hostedModelsSupported } from './device';
export type { ModelId } from './manifest';
export type ModelState = 'not-hosted' | 'not-downloaded' | 'downloading' | 'ready';
export interface ModelProgress {
  loaded: number;
  total: number;
}
export interface DownloadOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ModelProgress) => void;
}
export interface HostedModel {
  id: ModelId;
  displayName: string;
  purpose: 'transcription' | 'prepared-voice';
  downloadBytes: number;
}
export type ModelErrorReason =
  | 'not-hosted'
  | 'unsupported'
  | 'not-ready'
  | 'busy'
  | 'integrity'
  | 'network'
  | 'aborted'
  | 'timeout';
export class ModelError extends Error {
  constructor(
    public readonly reason: ModelErrorReason,
    message: string
  ) {
    super(message);
    this.name = 'ModelError';
  }
}
const BASE = '/models/';
let manifestPromise: Promise<ModelManifest | null> | undefined;
const downloads = new Map<ModelId, { controller: AbortController; done: Promise<void> }>();

/** Set by the build. Undefined in tests and the dev server, where the request is still made. */
declare const __HOSTED_MODELS__: boolean | undefined;

async function readManifest(signal: AbortSignal): Promise<ModelManifest | null> {
  const response = await fetch(`${BASE}manifest.json`, {
    redirect: 'error',
    credentials: 'same-origin',
    signal,
  });
  if (!response.ok || signal.aborted) {
    void response.body?.cancel().catch(() => {});
    return null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await abortable(reader.read(), signal);
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 1_000_000) return null;
      text += decoder.decode(value, { stream: true });
    }
    return parseManifest(JSON.parse(text + decoder.decode()));
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function manifest(): Promise<ModelManifest | null> {
  if (typeof __HOSTED_MODELS__ !== 'undefined' && !__HOSTED_MODELS__) return null;
  if (!manifestPromise) {
    const signal = AbortSignal.timeout(5_000);
    manifestPromise = abortable(readManifest(signal), signal)
      .catch(() => null)
      .then((data) => {
        if (!data) manifestPromise = undefined;
        return data;
      });
  }
  return manifestPromise;
}
/** One small, memoized same-origin manifest request. Never fetches model bytes. */
export async function hostedModelsAvailable(): Promise<boolean> {
  return (await manifest()) !== null;
}
/** Sizes include the shared single-threaded runtime, since each model works on its own. */
export async function hostedModelCatalogue(): Promise<HostedModel[]> {
  const data = await manifest();
  if (!data) return [];
  return MODEL_IDS.map((id) => ({
    id,
    displayName: id === 'kokoro' ? 'Kokoro' : 'Whisper tiny.en',
    purpose: id === 'kokoro' ? 'prepared-voice' : 'transcription',
    downloadBytes: data.models[id].reduce((sum, path) => sum + data.files[path].bytes, 0),
  }));
}
async function cacheName(id: ModelId, data: ModelManifest): Promise<string> {
  return `${MODEL_CACHE_PREFIX}${id}-${await sha256(new TextEncoder().encode(JSON.stringify(data)))}`;
}
const urlFor = (path: string) => new URL(`${BASE}${path}`, location.origin).href;
function abort(signal?: AbortSignal) {
  signal?.throwIfAborted();
}

export async function getModelState(id: ModelId): Promise<ModelState> {
  const data = await manifest();
  if (!data) return 'not-hosted';
  if (downloads.has(id)) return 'downloading';
  try {
    return (await cacheIsReady(id, data, await cacheName(id, data))) ? 'ready' : 'not-downloaded';
  } catch {
    return 'not-downloaded';
  }
}

async function cacheIsReady(id: ModelId, data: ModelManifest, name: string): Promise<boolean> {
  if (!(await caches.has(name))) return false;
  const cache = await caches.open(name);
  for (const path of data.models[id]) {
    const response = await cache.match(urlFor(path));
    if (!response || Number(response.headers.get('content-length')) !== data.files[path].bytes)
      return false;
  }
  return true;
}

/** Fetch bounded chunks and verify both chunk and assembled hashes before returning bytes. */
async function assembleFile(
  file: ModelFile,
  signal: AbortSignal,
  onBytes: (loaded: number) => void
): Promise<Uint8Array<ArrayBuffer>> {
  const output = new Uint8Array(file.bytes);
  let offset = 0;
  for (const part of file.parts) {
    abort(signal);
    const request = fetch(urlFor(part.path), {
      signal,
      redirect: 'error',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const response = await abortable(
      request.then((response) => {
        if (signal.aborted || !response.ok) void response.body?.cancel().catch(() => {});
        signal.throwIfAborted();
        return response;
      }),
      signal
    );
    if (!response.ok || !response.body) throw new ModelError('network', 'Model download failed.');
    const reader = response.body.getReader();
    const start = offset;
    try {
      while (true) {
        const { value, done } = await abortable(reader.read(), signal);
        if (done) break;
        abort(signal);
        if (offset + value.length > start + part.bytes)
          throw new ModelError('integrity', 'Model chunk size mismatch.');
        output.set(value, offset);
        offset += value.length;
        if (value.length) onBytes(offset);
      }
    } finally {
      void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    if (
      offset - start !== part.bytes ||
      (await sha256(output.slice(start, offset))) !== part.sha256
    )
      throw new ModelError('integrity', 'Model chunk integrity failure.');
  }
  if (offset !== file.bytes || (await sha256(output)) !== file.sha256)
    throw new ModelError('integrity', 'Model integrity failure.');
  abort(signal);
  return output;
}

/** The sole model-byte network path. Call only after a visitor accepts the displayed size. */
export async function downloadModel(id: ModelId, options: DownloadOptions = {}): Promise<void> {
  if (options.signal?.aborted) throw new ModelError('aborted', 'Model download cancelled.');
  if (!hostedModelsSupported().supported)
    throw new ModelError('unsupported', 'Hosted models require a supported desktop browser.');
  if (downloads.size) throw new ModelError('busy', 'A model is already downloading.');

  const controller = new AbortController();
  const { signal } = controller;
  const cancel = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener('abort', cancel, { once: true });
  let stall: ReturnType<typeof setTimeout> | undefined;
  const resetStall = () => {
    clearTimeout(stall);
    stall = setTimeout(
      () => controller.abort(new DOMException('Model download stalled.', 'TimeoutError')),
      30_000
    );
  };
  resetStall();

  const done = (async () => {
    const data = await abortable(manifest(), signal);
    if (!data) throw new ModelError('not-hosted', 'This site does not host models.');
    const name = await abortable(cacheName(id, data), signal);
    const alreadyReady = await abortable(cacheIsReady(id, data, name), signal);
    if (alreadyReady) return;

    let completed = false;
    try {
      signal.throwIfAborted();
      const cache = await caches.open(name);
      signal.throwIfAborted();
      const total = data.models[id].reduce((n, path) => n + data.files[path].bytes, 0);
      let loaded = 0;
      options.onProgress?.({ loaded, total });
      for (const path of data.models[id]) {
        const bytes = await assembleFile(data.files[path], signal, (fileBytes) => {
          resetStall();
          options.onProgress?.({ loaded: loaded + fileBytes, total });
        });
        signal.throwIfAborted();
        await cache.put(
          urlFor(path),
          new Response(bytes, {
            headers: {
              'Content-Length': String(bytes.length),
              'Content-Type': path.endsWith('.json')
                ? 'application/json'
                : path.endsWith('.mjs')
                  ? 'text/javascript'
                  : 'application/octet-stream',
            },
          })
        );
        loaded += bytes.length;
      }
      signal.throwIfAborted();
      completed = true;
    } finally {
      if (!completed) await caches.delete(name);
    }
  })().finally(() => {
    downloads.delete(id);
    clearTimeout(stall);
    options.signal?.removeEventListener('abort', cancel);
  });
  downloads.set(id, { controller, done });
  try {
    await abortable(done, signal);
  } catch (error) {
    if (signal.aborted) {
      if (signal.reason?.name === 'TimeoutError')
        throw new ModelError('timeout', 'Model download stalled.');
      throw new ModelError('aborted', 'Model download cancelled.');
    }
    throw error;
  }
}

/** Cancels a pending download and removes every cached revision of this model. */
export async function deleteModel(id: ModelId): Promise<void> {
  const running = downloads.get(id);
  running?.controller.abort();
  await running?.done.catch(() => {});
  for (const name of await caches.keys())
    if (name.startsWith(`${MODEL_CACHE_PREFIX}${id}-`)) await caches.delete(name);
}

/** Transformers.js fetch hook. Reads verified assembled files only and never falls through to the network. */
export async function createModelFetch(id: ModelId): Promise<typeof fetch> {
  const data = await manifest();
  if (!data || (await getModelState(id)) !== 'ready')
    throw new ModelError('not-ready', 'Download this model before using it.');
  const cache = await caches.open(await cacheName(id, data));
  return async (input, init) => {
    abort(init?.signal ?? undefined);
    const url = new URL(input instanceof Request ? input.url : input.toString(), location.origin);
    const path = url.pathname.slice(BASE.length);
    if (
      url.origin !== location.origin ||
      !url.pathname.startsWith(BASE) ||
      url.search ||
      !data.models[id].includes(path)
    )
      throw new ModelError('not-ready', 'Unlisted model request refused.');
    const saved = await cache.match(url.href);
    if (!saved) throw new ModelError('not-ready', 'This model was removed from this device.');
    return saved;
  };
}
