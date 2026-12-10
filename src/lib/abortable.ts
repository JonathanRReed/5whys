/** Stop waiting even when the underlying API does not accept a signal. */
export async function abortable<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  let rejectOnAbort: (() => void) | undefined;
  const cancelled = new Promise<never>((_, reject) => {
    rejectOnAbort = () => reject(signal.reason);
    if (signal.aborted) rejectOnAbort();
    else signal.addEventListener('abort', rejectOnAbort, { once: true });
  });
  try {
    return await Promise.race([cancelled, work]);
  } finally {
    if (rejectOnAbort) signal.removeEventListener('abort', rejectOnAbort);
  }
}
