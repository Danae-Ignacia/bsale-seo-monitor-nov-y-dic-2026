import { fetchPage } from '../lib/http.mjs';

const locs = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

// Descarga el sitemap (y sitemaps índice) y devuelve la lista de URLs declaradas.
export async function checkSitemap(site, cfg, declared = []) {
  const issues = [];
  const start = declared.length ? declared : [`${site.origin}/sitemap.xml`];
  const urls = new Set();
  const visited = new Set();
  const queue = [...start];
  while (queue.length && visited.size < 50) {
    const smUrl = queue.shift();
    if (visited.has(smUrl)) continue;
    visited.add(smUrl);
    const res = await fetchPage(smUrl, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs });
    if (res.status !== 200) {
      issues.push({ code: 'sitemap_unavailable', severity: 'alta', url: smUrl, detail: `Sitemap respondió ${res.status || res.error}` });
      continue;
    }
    if (/<sitemapindex\b/i.test(res.body)) queue.push(...locs(res.body));
    else locs(res.body).forEach((u) => urls.add(u));
  }

  const siteHost = new URL(site.origin).host;
  const patterns = cfg.suspiciousUrlPatterns.map((p) => new RegExp(p, 'i'));
  for (const u of urls) {
    let parsed;
    try {
      parsed = new URL(u);
    } catch {
      issues.push({ code: 'sitemap_invalid_url', severity: 'media', url: u, detail: 'URL inválida en sitemap' });
      continue;
    }
    if (parsed.host !== siteHost) issues.push({ code: 'sitemap_foreign_host', severity: 'media', url: u, detail: `URL de otro host en sitemap (${parsed.host})` });
    if (patterns.some((re) => re.test(parsed.pathname))) {
      issues.push({ code: 'sitemap_test_url', severity: 'media', url: u, detail: 'URL con apariencia de prueba/interna publicada en el sitemap' });
    }
  }
  return { sitemaps: [...visited], urls: [...urls], issues };
}
