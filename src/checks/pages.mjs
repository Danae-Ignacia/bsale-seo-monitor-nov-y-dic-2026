import { fetchPage, pool } from '../lib/http.mjs';
import { parseHtml, normalizeUrl } from '../lib/parse.mjs';

// Audita cada URL del sitemap + páginas clave. Devuelve registros compactos e issues.
export async function auditPages(site, cfg, urls, { keyUrls = new Set(), onProgress } = {}) {
  let done = 0;
  const records = await pool(urls, cfg.concurrencyPerSite, async (url) => {
    const res = await fetchPage(url, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs });
    done++;
    if (onProgress && done % 50 === 0) onProgress(done, urls.length);
    const rec = {
      url,
      status: res.status,
      error: res.error,
      finalUrl: res.finalUrl,
      redirects: res.chain.map((c) => c.status),
      ms: res.ms,
      key: keyUrls.has(normalizeUrl(url)),
    };
    if (res.status === 200 && /html/i.test(res.contentType)) {
      const p = parseHtml(res.body, res.finalUrl);
      Object.assign(rec, p, { xRobotsTag: res.xRobotsTag.toLowerCase() });
    }
    return rec;
  });

  const issues = [];
  const add = (code, severity, url, detail) => issues.push({ code, severity, url, detail });
  const siteHost = new URL(site.origin).host;
  const isListing = (u) => /\/(collection|brand)\//.test(u);

  for (const r of records) {
    const u = r.url;
    if (r.status === 0) { add('fetch_error', 'alta', u, `No respondió: ${r.error}`); continue; }
    if (r.status >= 400) { add('http_error', 'alta', u, `Responde ${r.status} y está en el sitemap`); continue; }
    if (r.redirects.length) add('sitemap_redirect', 'media', u, `URL del sitemap redirige (${r.redirects.join('→')}) a ${r.finalUrl}`);
    if (r.title === undefined) continue; // no HTML

    const noindex = /noindex/.test(r.robotsMeta) || /noindex/.test(r.xRobotsTag || '');
    if (noindex) add('noindex_in_sitemap', 'alta', u, 'Página con noindex publicada en el sitemap');

    // Canonical
    if (!r.canonicals.length) add('canonical_missing', 'media', u, 'Sin <link rel="canonical">');
    else if (r.canonicals.length > 1) add('canonical_multiple', 'media', u, `${r.canonicals.length} canonicals distintos`);
    else {
      const c = r.canonicals[0];
      let cHost = '';
      try { cHost = new URL(c).host; } catch {}
      if (cHost && cHost !== siteHost) add('canonical_cross_domain', 'alta', u, `Canonical apunta a otro dominio: ${c}`);
      else if (normalizeUrl(c) !== normalizeUrl(r.finalUrl)) add('canonical_other', 'baja', u, `Canonical apunta a otra URL: ${c}`);
    }

    // Title y description
    if (!r.title) add('title_missing', 'alta', u, 'Sin <title>');
    else if (r.title.length < 25 || r.title.length > 65) add('title_length', 'baja', u, `Title de ${r.title.length} caracteres: "${r.title}"`);
    if (!r.description) add('description_missing', 'media', u, 'Sin meta description');
    else if (r.description.length < 70 || r.description.length > 165) add('description_length', 'baja', u, `Description de ${r.description.length} caracteres`);

    // Estructura
    if (!r.h1.length) add('h1_missing', 'media', u, 'Sin H1');
    else if (r.h1.length > 1) add('h1_multiple', 'baja', u, `${r.h1.length} H1: ${r.h1.slice(0, 3).map((h) => `"${h.slice(0, 50)}"`).join(', ')}`);
    if (!r.lang) add('lang_missing', 'baja', u, 'Sin atributo lang en <html>');

    // Datos estructurados
    const badLd = r.jsonLd.filter((j) => !j.ok);
    if (badLd.length) add('jsonld_invalid', 'alta', u, `JSON-LD con error de sintaxis: ${badLd[0].error}`);
    if (r.key && !r.jsonLd.some((j) => j.ok)) add('jsonld_missing_key', 'media', u, 'Página clave sin datos estructurados');

    // Contenido visible en HTML inicial (lo que leen los crawlers de IA que no ejecutan JS)
    if (!isListing(u) && r.wordCount < 250) add('thin_content', r.key ? 'media' : 'baja', u, `Solo ${r.wordCount} palabras en el HTML inicial`);

    // Imágenes
    if (r.images.noAlt) add('img_no_alt', 'baja', u, `${r.images.noAlt} de ${r.images.total} imágenes sin atributo alt`);
    if (r.key && r.images.noDimensions) add('img_no_dimensions', 'baja', u, `${r.images.noDimensions} imágenes sin width/height (riesgo de CLS)`);

    // OG
    if (r.key && !r.og.image) add('og_image_missing', 'baja', u, 'Sin og:image');
  }

  // Duplicados en todo el sitio
  const dupes = (field, code, severity, label) => {
    const map = new Map();
    for (const r of records) if (r[field] && !(r.redirects?.length)) map.set(r[field], [...(map.get(r[field]) || []), r.url]);
    for (const [value, list] of map) {
      if (list.length > 1) add(code, severity, list[0], `${label} repetido en ${list.length} URLs ("${value.slice(0, 70)}"): ${list.slice(1, 4).join(', ')}${list.length > 4 ? '…' : ''}`);
    }
  };
  dupes('title', 'title_duplicate', 'media', 'Title');
  dupes('description', 'description_duplicate', 'baja', 'Description');

  return { records, issues };
}

// Para páginas clave: verifica que los hreflang respondan 200 y sean recíprocos.
export async function checkHreflang(keyRecords, cfg) {
  const issues = [];
  for (const r of keyRecords) {
    if (!r.hreflang?.length) {
      issues.push({ code: 'hreflang_missing', severity: 'baja', url: r.url, detail: 'Página clave sin hreflang' });
      continue;
    }
    const targets = r.hreflang.filter((h) => normalizeUrl(h.href) !== normalizeUrl(r.finalUrl) && h.lang !== 'x-default');
    for (const t of targets) {
      const res = await fetchPage(t.href, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs });
      if (res.status !== 200 || res.chain.length) {
        issues.push({ code: 'hreflang_target_error', severity: 'media', url: r.url, detail: `hreflang ${t.lang} → ${t.href} responde ${res.status}${res.chain.length ? ' tras redirección' : ''}` });
        continue;
      }
      const back = parseHtml(res.body, res.finalUrl).hreflang;
      if (!back.some((b) => normalizeUrl(b.href) === normalizeUrl(r.finalUrl))) {
        issues.push({ code: 'hreflang_not_reciprocal', severity: 'media', url: r.url, detail: `${t.href} (${t.lang}) no enlaza de vuelta con hreflang` });
      }
    }
  }
  return issues;
}
