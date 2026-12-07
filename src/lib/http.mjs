// Fetch con seguimiento manual de redirecciones para registrar la cadena completa.
const MAX_BODY = 3 * 1024 * 1024;

export async function fetchPage(url, opts = {}) {
  // Hasta 2 reintentos ante timeout, error de red o 5xx (caídas momentáneas del servidor),
  // para no reportar falsos positivos.
  let res = await fetchOnce(url, opts);
  for (let attempt = 1; attempt <= 2 && (res.status === 0 || res.status >= 500); attempt++) {
    await new Promise((r) => setTimeout(r, 4000 * attempt));
    res = await fetchOnce(url, opts);
  }
  return res;
}

async function fetchOnce(url, { userAgent, timeoutMs = 20000, maxRedirects = 5, method = 'GET', readBody = true } = {}) {
  const chain = [];
  let current = url;
  const started = Date.now();

  for (let i = 0; i <= maxRedirects; i++) {
    let res;
    try {
      res = await fetch(current, {
        method,
        redirect: 'manual',
        headers: { 'user-agent': userAgent, accept: 'text/html,application/xhtml+xml,application/xml,text/plain;q=0.9,*/*;q=0.8' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      return { url, finalUrl: current, status: 0, error: err.name === 'TimeoutError' ? 'timeout' : String(err.cause?.code || err.message), chain, ms: Date.now() - started };
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      const next = new URL(res.headers.get('location'), current).toString();
      chain.push({ from: current, to: next, status: res.status });
      await res.body?.cancel();
      current = next;
      continue;
    }

    let body = '';
    if (readBody && method !== 'HEAD') {
      const buf = await res.arrayBuffer();
      body = new TextDecoder('utf-8').decode(buf.byteLength > MAX_BODY ? buf.slice(0, MAX_BODY) : buf);
    } else {
      await res.body?.cancel();
    }
    return {
      url,
      finalUrl: current,
      status: res.status,
      contentType: res.headers.get('content-type') || '',
      xRobotsTag: res.headers.get('x-robots-tag') || '',
      chain,
      body,
      ms: Date.now() - started,
    };
  }
  return { url, finalUrl: current, status: 0, error: 'too_many_redirects', chain, ms: Date.now() - started };
}

// Ejecuta tareas con concurrencia limitada.
export async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let index = 0;
  async function run() {
    while (index < items.length) {
      const i = index++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}
