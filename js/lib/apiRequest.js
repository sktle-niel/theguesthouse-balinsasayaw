export async function requestApi(url, options = {}, { binary = false, fallback = "The server could not complete this request.", timeoutMs = 15_000 } = {}) {
  const { signal, ...request } = options;
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, { ...request, signal: controller.signal });
    if (binary && response.ok) return await response.blob();
    const data = await response.json().catch((error) => {
      if (controller.signal.aborted) throw error;
      return null;
    });
    if (response.ok) return data;
    const error = new Error(typeof data?.error === "string" ? data.error : fallback);
    error.status = response.status;
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
