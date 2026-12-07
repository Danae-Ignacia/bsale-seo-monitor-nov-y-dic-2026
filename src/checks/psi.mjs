import { pool } from '../lib/http.mjs';

// PageSpeed Insights API v5: datos de campo (CrUX, usuarios reales) + laboratorio (Lighthouse).
// Requiere PSI_API_KEY (Google Cloud, API "PageSpeed Insights API" habilitada).
const THRESHOLDS = {
  LARGEST_CONTENTFUL_PAINT_MS: { good: 2500, poor: 4000, label: 'LCP', unit: 'ms' },
  INTERACTION_TO_NEXT_PAINT: { good: 200, poor: 500, label: 'INP', unit: 'ms' },
  CUMULATIVE_LAYOUT_SHIFT_SCORE: { good: 10, poor: 25, label: 'CLS', unit: '/100' }, // CrUX entrega CLS x100
};

async function runPsi(url, strategy, key) {
  const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  api.searchParams.set('url', url);
  api.searchParams.set('strategy', strategy);
  api.searchParams.set('category', 'performance');
  api.searchParams.set('key', key);
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(api, { signal: AbortSignal.timeout(120000) }).catch((e) => ({ ok: false, status: 0, e }));
    if (res.ok) return res.json();
    if (attempt === 3 || (res.status && res.status < 500 && res.status !== 429)) {
      const txt = res.text ? (await res.text()).slice(0, 200) : String(res.e);
      throw new Error(`PSI ${res.status}: ${txt}`);
    }
    await new Promise((r) => setTimeout(r, 5000 * attempt));
  }
}

function field(exp) {
  if (!exp?.metrics) return null;
  const out = { category: exp.overall_category || null };
  for (const [k, t] of Object.entries(THRESHOLDS)) {
    const m = exp.metrics[k];
    if (m) out[t.label] = { p75: m.percentile, category: m.category };
  }
  return out;
}

export async function checkPsi(urls, { strategy = 'mobile' } = {}) {
  const key = process.env.PSI_API_KEY;
  if (!key) return { skipped: 'Sin PSI_API_KEY', results: [], issues: [] };
  const issues = [];
  const results = await pool(urls, 2, async (url) => {
    try {
      const data = await runPsi(url, strategy, key);
      const lh = data.lighthouseResult;
      const audits = lh?.audits || {};
      const r = {
        url,
        strategy,
        score: lh?.categories?.performance?.score != null ? Math.round(lh.categories.performance.score * 100) : null,
        lab: {
          LCP: audits['largest-contentful-paint']?.numericValue ?? null,
          CLS: audits['cumulative-layout-shift']?.numericValue ?? null,
          TBT: audits['total-blocking-time']?.numericValue ?? null,
        },
        // Si la URL no tiene tráfico suficiente, PSI devuelve datos del origen (origin_fallback).
        fieldPage: data.loadingExperience?.origin_fallback ? null : field(data.loadingExperience),
        fieldOrigin: field(data.originLoadingExperience),
        lcpElement: audits['largest-contentful-paint-element']?.details?.items?.[0]?.items?.[0]?.node?.snippet?.slice(0, 160) || null,
      };
      // Solo se alerta con datos de campo (usuarios reales), que es lo que usa Google.
      const f = r.fieldPage || null;
      if (f) {
        for (const t of Object.values(THRESHOLDS)) {
          const m = f[t.label];
          if (m && m.category !== 'FAST') {
            const sev = m.category === 'SLOW' ? 'alta' : 'media';
            const val = t.label === 'CLS' ? (m.p75 / 100).toFixed(2) : `${m.p75} ms`;
            issues.push({ code: `cwv_${t.label.toLowerCase()}`, severity: sev, url, detail: `${t.label} p75 (usuarios reales, ${strategy}) = ${val} → ${m.category === 'SLOW' ? 'Malo' : 'Necesita mejora'}` });
          }
        }
      }
      if (r.score != null && r.score < 50) issues.push({ code: 'lab_score_low', severity: 'baja', url, detail: `Lighthouse ${strategy}: ${r.score}/100 (laboratorio, referencial)` });
      return r;
    } catch (err) {
      return { url, strategy, error: err.message };
    }
  });
  return { results, issues };
}
