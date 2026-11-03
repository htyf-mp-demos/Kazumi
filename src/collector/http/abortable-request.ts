/** Race the caller's cancellation like Dio.listenCancelForAsyncTask. The native
 * fetch receives the same signal, but a late platform completion is still
 * consumed and cannot continue response publication/parsing. */
export async function abortableRequest<T>(
  work: () => Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  const reason = () => signal.reason ?? new Error('请求已被取消，请重新请求');
  if (signal.aborted) throw reason();
  let stop!: () => void;
  const cancelled = new Promise<never>((_resolve, reject) => {
    stop = () => reject(reason());
    signal.addEventListener('abort', stop, { once: true });
  });
  try {
    const result = await Promise.race([work(), cancelled]);
    if (signal.aborted) throw reason();
    return result;
  } finally {
    signal.removeEventListener('abort', stop);
  }
}
