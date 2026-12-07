import { fetchPage, pool } from '../lib/http.mjs';

// Revisa /llms.txt: existencia, estructura mínima y estado de cada enlace.
export async function checkLlms(site, cfg) {
  const url = `${site.origin}/llms.txt`;
  const res = await fetchPage(url, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs });
  const issues = [];
  if (res.status !== 200) {
    issues.push({ code: 'llms_missing', severity: 'media', url, detail: `llms.txt respondió ${res.status || res.error}` });
    return { status: res.status, issues };
  }
  const body = res.body;
  const hasH1 = /^#\s+\S/m.test(body);
  const hasSummary = /^>\s+\S/m.test(body);
  const sections = (body.match(/^##\s+.+$/gm) || []).map((s) => s.replace(/^##\s+/, ''));
  if (!hasH1) issues.push({ code: 'llms_no_h1', severity: 'baja', url, detail: 'llms.txt no inicia con un título "# Nombre"' });
  if (!hasSummary) issues.push({ code: 'llms_no_summary', severity: 'baja', url, detail: 'llms.txt no tiene resumen en bloque "> ..."' });

  const links = [...new Set([...body.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)].map((m) => m[1]))];
  const siteHost = new URL(site.origin).host;
  const trusted = (cfg.trustedHosts || []).map((p) => new RegExp(p, 'i'));
  const checked = await pool(links, cfg.concurrencyPerSite, (href) =>
    fetchPage(href, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs, readBody: false })
  );
  for (const r of checked) {
    const host = new URL(r.url).host;
    if (r.status >= 400 || r.status === 0) {
      issues.push({ code: 'llms_broken_link', severity: 'media', url: r.url, detail: `Enlace de llms.txt responde ${r.status || r.error}` });
    } else if (r.chain.length) {
      const sev = host !== siteHost ? 'media' : 'baja';
      issues.push({
        code: 'llms_redirect_link',
        severity: sev,
        url: r.url,
        detail: `Enlace de llms.txt redirige (${r.chain.map((c) => c.status).join('→')}) a ${r.finalUrl}. Conviene enlazar la URL final.`,
      });
    } else if (host !== siteHost && !trusted.some((re) => re.test(host))) {
      issues.push({ code: 'llms_external_host', severity: 'baja', url: r.url, detail: `Enlace apunta a otro host (${host})` });
    }
  }
  return { status: 200, bytes: body.length, sections, links: links.length, issues };
}
