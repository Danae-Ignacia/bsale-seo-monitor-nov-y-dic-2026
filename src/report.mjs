// Genera el informe semanal en Markdown, con comparación contra la ejecución anterior.

export const LABELS = {
  robots_unavailable: 'robots.txt no disponible',
  robots_bot_blocked: 'Bot de buscador/IA bloqueado en robots.txt',
  robots_no_sitemap: 'robots.txt sin Sitemap',
  llms_missing: 'llms.txt no disponible',
  llms_no_h1: 'llms.txt sin título',
  llms_no_summary: 'llms.txt sin resumen',
  llms_broken_link: 'Enlace roto en llms.txt',
  llms_redirect_link: 'Enlace de llms.txt con redirección',
  llms_external_host: 'Enlace de llms.txt a otro host',
  sitemap_unavailable: 'Sitemap no disponible',
  sitemap_invalid_url: 'URL inválida en sitemap',
  sitemap_foreign_host: 'URL de otro dominio en sitemap',
  sitemap_test_url: 'URL de prueba/interna en sitemap',
  fetch_error: 'URL sin respuesta',
  http_error: 'URL con error 4xx/5xx en sitemap',
  sitemap_redirect: 'URL del sitemap que redirige',
  noindex_in_sitemap: 'Página noindex dentro del sitemap',
  canonical_missing: 'Sin canonical',
  canonical_multiple: 'Canonical múltiple',
  canonical_cross_domain: 'Canonical hacia otro dominio',
  canonical_other: 'Canonical hacia otra URL',
  title_missing: 'Sin title',
  title_length: 'Title muy corto o muy largo',
  title_duplicate: 'Title duplicado',
  description_missing: 'Sin meta description',
  description_length: 'Description muy corta o muy larga',
  description_duplicate: 'Description duplicada',
  h1_missing: 'Sin H1',
  h1_multiple: 'Más de un H1',
  lang_missing: 'Sin lang en <html>',
  jsonld_invalid: 'JSON-LD con error de sintaxis',
  jsonld_missing_key: 'Página clave sin datos estructurados',
  thin_content: 'Poco texto en el HTML inicial',
  img_no_alt: 'Imágenes sin alt',
  img_no_dimensions: 'Imágenes sin width/height',
  og_image_missing: 'Sin og:image',
  hreflang_missing: 'Página clave sin hreflang',
  hreflang_target_error: 'hreflang hacia URL con error o redirección',
  hreflang_not_reciprocal: 'hreflang no recíproco',
  key_not_in_sitemap: 'Página clave fuera del sitemap',
  cwv_lcp: 'LCP fuera de umbral (usuarios reales)',
  cwv_inp: 'INP fuera de umbral (usuarios reales)',
  cwv_cls: 'CLS fuera de umbral (usuarios reales)',
  lab_score_low: 'Puntaje Lighthouse bajo',
};

const SEV_ORDER = { alta: 0, media: 1, baja: 2 };
const SEV_ICON = { alta: '🔴', media: '🟠', baja: '⚪' };
let currentOrigin = '';
const short = (u) => (currentOrigin && u.startsWith(currentOrigin) ? u.slice(currentOrigin.length) || '/' : u);
const esc = (s = '') => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function groupByCode(issues) {
  const map = new Map();
  for (const i of issues) {
    if (!map.has(i.code)) map.set(i.code, { code: i.code, severity: i.severity, items: [] });
    const g = map.get(i.code);
    if (SEV_ORDER[i.severity] < SEV_ORDER[g.severity]) g.severity = i.severity;
    g.items.push(i);
  }
  return [...map.values()].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || b.items.length - a.items.length);
}

function cwvCell(m, isCls) {
  if (!m) return '—';
  const icon = m.category === 'FAST' ? '🟢' : m.category === 'AVERAGE' ? '🟠' : '🔴';
  return `${icon} ${isCls ? (m.p75 / 100).toFixed(2) : m.p75 + ' ms'}`;
}


const fmt = (n) => Math.round(n).toLocaleString('es-CL');
const pct = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)} %` : '—');

// Comparativo con el año anterior: separa la estacionalidad (fiestas, vacaciones) de los cambios reales.
function yoySection(y, t) {
  if (!y) return [];
  if (y.skipped) return [`_Comparativo con el año anterior no disponible: ${y.skipped}_`, ''];
  const out = ['**Comparado con el año anterior** (mismos días de la semana, 364 días antes)', '',
    '| Período | Clics | Clics año anterior | Variación | Impresiones vs año anterior | Posición (año anterior) |', '|---|---|---|---|---|---|',
    `| 28 días (${y.period.startDate} a ${y.period.endDate} el año pasado) | ${fmt(t.clicks)} | ${fmt(y.clicks)} | ${pct(t.clicks, y.clicks)} | ${pct(t.impressions, y.impressions)} | ${t.position} (${y.position ?? '—'}) |`,
    `| Última semana | ${fmt(y.week.clicks)} | ${fmt(y.weekYearAgo.clicks)} | ${pct(y.week.clicks, y.weekYearAgo.clicks)} | ${pct(y.week.impressions, y.weekYearAgo.impressions)} | ${y.week.position ?? '—'} (${y.weekYearAgo.position ?? '—'}) |`];
  if (t.brandClicks != null && y.brandClicks) {
    out.push(`| 28 días, solo marca (aprox.) | ${fmt(t.brandClicks)} | ${fmt(y.brandClicks)} | ${pct(t.brandClicks, y.brandClicks)} | | |`,
      `| 28 días, sin marca (aprox.) | ${fmt(t.clicks - t.brandClicks)} | ${fmt(y.clicks - y.brandClicks)} | ${pct(t.clicks - t.brandClicks, y.clicks - y.brandClicks)} | | |`);
  }
  out.push('');
  const months = y.monthly || [];
  if (months.length) {
    const byKey = new Map(months.map((m) => [m.mes, m]));
    const recent = months.slice(-6);
    out.push('**Clics por mes y mismo mes del año anterior**', '', '| Mes | Clics | Año anterior | Variación | Cambio vs mes previo |', '|---|---|---|---|---|');
    for (const m of recent) {
      const [yy, mm] = m.mes.split('-');
      const ly = byKey.get(`${+yy - 1}-${mm}`);
      const prevKey = mm === '01' ? `${+yy - 1}-12` : `${yy}-${String(+mm - 1).padStart(2, '0')}`;
      const pm = byKey.get(prevKey);
      out.push(`| ${m.mes}${m.complete ? '' : ' (parcial)'} | ${fmt(m.clicks)} | ${ly ? fmt(ly.clicks) : '—'} | ${ly && m.complete ? pct(m.clicks, ly.clicks) : '—'} | ${pm && m.complete ? pct(m.clicks, pm.clicks) : '—'} |`);
    }
    // Estacionalidad: cómo cambió el año pasado el mes actual frente al anterior
    const cur = months[months.length - 1];
    const [cy, cm] = cur.mes.split('-');
    const lyCur = byKey.get(`${+cy - 1}-${cm}`);
    const lyPrev = byKey.get(cm === '01' ? `${+cy - 2}-12` : `${+cy - 1}-${String(+cm - 1).padStart(2, '0')}`);
    if (lyCur?.complete && lyPrev?.complete) {
      out.push('', `Estacionalidad: el año pasado, ${lyCur.mes} tuvo ${pct(lyCur.clicks, lyPrev.clicks)} de clics frente a ${lyPrev.mes}.`);
    }
    out.push('');
  }
  return out;
}

function gscSection(g) {
  const out = ['### Search Console — últimos 28 días', ''];
  if (!g) return [];
  if (g.skipped) return [...out, `_No disponible: ${g.skipped}_`, ''];
  const t = g.totals;
  const posDelta = t.positionPrev ? (t.position <= t.positionPrev ? `mejoró ${Math.abs(t.position - t.positionPrev).toFixed(1)}` : `empeoró ${(t.position - t.positionPrev).toFixed(1)}`) : '—';
  out.push(
    `Propiedad \`${g.property}\`${g.filteredTo ? ` (solo páginas de ${g.filteredTo}; sin login, ayuda ni otros subdominios)` : ''} · ${g.period.startDate} a ${g.period.endDate}, comparado con los 28 días anteriores.`, '',
    '| Clics | Impresiones | CTR | Posición media |', '|---|---|---|---|',
    `| ${fmt(t.clicks)} (${pct(t.clicks, t.clicksPrev)}) | ${fmt(t.impressions)} (${pct(t.impressions, t.impressionsPrev)}) | ${t.ctr} % (antes ${t.ctrPrev} %) | ${t.position} (${posDelta}) |`, ''
  );
  out.push(...yoySection(g.yearAgo, t));
  const table = (title, rows, label, extra) => {
    if (!rows.length) return;
    out.push(`**${title}**`, '', `| ${label} | Clics | Δ clics | Impresiones | CTR | Posición |`, '|---|---|---|---|---|---|');
    rows.forEach((r) => out.push(`| ${esc(extra ? short(r.key) : r.key).slice(0, 90)} | ${fmt(r.clicks)} | ${r.clicks - r.clicksPrev >= 0 ? '+' : ''}${fmt(r.clicks - r.clicksPrev)} | ${fmt(r.impressions)} | ${r.ctr} % | ${r.position}${r.positionPrev != null ? ` (antes ${r.positionPrev})` : ''} |`));
    out.push('');
  };
  table('Consultas con más clics', g.topQueries.slice(0, 10), 'Consulta');
  table('Oportunidades: muchas impresiones en posiciones 4–15', g.opportunities, 'Consulta');
  table('Consultas que más clics perdieron', g.losers, 'Consulta');
  table('Páginas con más clics', g.topPages.slice(0, 10), 'Página', true);
  table('Páginas que más clics perdieron', g.pageLosers, 'Página', true);
  return out;
}

function siteSection({ current: c, previous: p }) {
  const out = [];
  const s = c.summary;
  currentOrigin = c.site.origin;
  out.push(`## ${c.site.name} — ${c.site.origin}`, '');
  out.push(
    `| URLs en sitemap | Auditadas | 200 OK | Errores | Redirecciones | Con JSON-LD | Resp. media | 🔴 | 🟠 | ⚪ |`,
    `|---|---|---|---|---|---|---|---|---|---|`,
    `| ${s.sitemapUrls} | ${s.audited} | ${s.ok200} | ${s.errors4xx5xx} | ${s.redirects} | ${s.withJsonLd} | ${s.avgResponseMs} ms | ${s.issuesBySeverity.alta} | ${s.issuesBySeverity.media} | ${s.issuesBySeverity.baja} |`,
    ''
  );

  // Cambios vs semana anterior
  if (p) {
    const prevIds = new Set(p.issues.map((i) => i.id));
    const curIds = new Set(c.issues.map((i) => i.id));
    const nuevos = c.issues.filter((i) => !prevIds.has(i.id));
    const resueltos = p.issues.filter((i) => !curIds.has(i.id));
    out.push(`### Cambios desde ${p.date}`, '');
    out.push(`- URLs en sitemap: ${p.summary.sitemapUrls} → ${s.sitemapUrls}`);
    out.push(`- Problemas nuevos: **${nuevos.length}** · Resueltos: **${resueltos.length}**`, '');
    const top = (list) => list.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]).slice(0, 15);
    if (nuevos.length) {
      out.push('**Nuevos**', '');
      top(nuevos).forEach((i) => out.push(`- ${SEV_ICON[i.severity]} ${LABELS[i.code] || i.code}: \`${short(i.url)}\` — ${i.detail}`));
      if (nuevos.length > 15) out.push(`- … y ${nuevos.length - 15} más`);
      out.push('');
    }
    if (resueltos.length) {
      out.push('**Resueltos**', '');
      top(resueltos).forEach((i) => out.push(`- ✅ ${LABELS[i.code] || i.code}: \`${short(i.url)}\``));
      if (resueltos.length > 15) out.push(`- … y ${resueltos.length - 15} más`);
      out.push('');
    }
    // Variación de Core Web Vitals
    const prevPsi = new Map((p.psi || []).map((r) => [r.url, r]));
    const deltas = [];
    for (const r of c.psi || []) {
      const old = prevPsi.get(r.url);
      for (const k of ['LCP', 'INP', 'CLS']) {
        const a = old?.fieldPage?.[k]?.p75, b = r.fieldPage?.[k]?.p75;
        if (a != null && b != null && a !== b && Math.abs(b - a) / Math.max(a, 1) >= 0.1) deltas.push(`- ${k} \`${short(r.url)}\`: ${a} → ${b}${k === 'CLS' ? ' (x100)' : ' ms'}`);
      }
    }
    if (deltas.length) out.push('**Variaciones de Core Web Vitals ≥ 10 %**', '', ...deltas, '');
  } else {
    out.push('_Primera ejecución: aún no hay semana anterior para comparar._', '');
  }

  out.push(...gscSection(c.gsc));

  // Rastreo para IA
  const bots = Object.entries(c.robots.bots || {});
  if (bots.length) {
    const blocked = bots.filter(([, b]) => b.blockedPaths.length);
    out.push('### Rastreo para buscadores e IA', '');
    out.push(blocked.length ? `🔴 Bloqueados: ${blocked.map(([n, b]) => `${n} (${b.blockedPaths.join(', ')})`).join('; ')}` : `🟢 Todos los bots revisados pueden rastrear las páginas clave (${bots.map(([n]) => n).join(', ')}).`);
    out.push(`- llms.txt: ${c.llms.status === 200 ? `🟢 disponible (${c.llms.links} enlaces; secciones: ${(c.llms.sections || []).join(', ') || '—'})` : `🔴 respondió ${c.llms.status}`}`, '');
  }

  // Core Web Vitals
  if (c.psi?.length) {
    out.push('### Core Web Vitals — páginas clave (móvil)', '');
    out.push('| Página | LCP campo | INP campo | CLS campo | Lighthouse | Elemento LCP |', '|---|---|---|---|---|---|');
    for (const r of c.psi) {
      if (r.error) { out.push(`| \`${short(r.url)}\` | error: ${esc(r.error.slice(0, 60))} | | | | |`); continue; }
      const f = r.fieldPage;
      out.push(`| \`${short(r.url)}\` | ${cwvCell(f?.LCP)} | ${cwvCell(f?.INP)} | ${cwvCell(f?.CLS, true)} | ${r.score ?? '—'} | ${r.lcpElement ? '`' + esc(r.lcpElement.slice(0, 70)) + '`' : '—'} |`);
    }
    const o = c.psi.find((r) => r.fieldOrigin)?.fieldOrigin;
    if (o) out.push('', `Origen completo (usuarios reales): LCP ${cwvCell(o.LCP)} · INP ${cwvCell(o.INP)} · CLS ${cwvCell(o.CLS, true)}`);
    out.push('', '_"—" en datos de campo = la URL no tiene tráfico suficiente en CrUX._', '');
  }

  // Páginas clave
  if (c.keyPages?.length) {
    out.push('### Páginas clave', '');
    out.push('| Página | Title | Palabras | Schema | hreflang |', '|---|---|---|---|---|');
    for (const k of c.keyPages) out.push(`| \`${short(k.url)}\` | ${esc(k.title?.slice(0, 70))} | ${k.wordCount} | ${k.jsonLdTypes.join(', ') || '—'} | ${k.hreflang.join(', ') || '—'} |`);
    out.push('');
  }

  // Todos los problemas agrupados
  out.push('### Problemas detectados', '');
  for (const g of groupByCode(c.issues)) {
    out.push(`<details><summary>${SEV_ICON[g.severity]} <b>${LABELS[g.code] || g.code}</b> — ${g.items.length}</summary>`, '');
    g.items.slice(0, 25).forEach((i) => out.push(`- \`${short(i.url)}\` — ${i.detail}`));
    if (g.items.length > 25) out.push(`- … y ${g.items.length - 25} más (ver data/${c.date}/${c.site.id}.json)`);
    out.push('', '</details>', '');
  }
  return out.join('\n');
}

export function buildReport(snapshots, date) {
  const head = [
    `# Monitoreo SEO/GEO Bsale — ${date}`,
    '',
    '| Sitio | URLs | 🔴 Alta | 🟠 Media | ⚪ Baja | Nuevos vs anterior |',
    '|---|---|---|---|---|---|',
    ...snapshots.map(({ current: c, previous: p }) => {
      const nuevos = p ? c.issues.filter((i) => !new Set(p.issues.map((x) => x.id)).has(i.id)).length : '—';
      const s = c.summary.issuesBySeverity;
      return `| ${c.site.name} | ${c.summary.sitemapUrls} | ${s.alta} | ${s.media} | ${s.baja} | ${nuevos} |`;
    }),
    '',
    '> Datos medidos automáticamente. Las causas y prioridades deben validarse antes de actuar.',
    '',
  ];
  return [...head, ...snapshots.map(siteSection)].join('\n');
}
