#!/usr/bin/env node
// Genera las tablas del dashboard (reports/dashboard/*.json) a partir de las ejecuciones guardadas en data/.
// Cada archivo es {rows, meta}: las filas que lee el dashboard y la descripción de cómo se calcularon.
// Uso: node src/dashboard-data.mjs
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LABELS } from './report.mjs';
import { isBrand } from './lib/brand.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'reports', 'dashboard');
const SELF = await readFile(fileURLToPath(import.meta.url), 'utf8');


const days = (await readdir(join(ROOT, 'data'))).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
if (!days.length) throw new Error('No hay ejecuciones en data/');
const latest = days.at(-1);

async function load(day) {
  const out = [];
  for (const f of (await readdir(join(ROOT, 'data', day))).filter((f) => f.endsWith('.json')).sort()) {
    out.push(JSON.parse(await readFile(join(ROOT, 'data', day, f), 'utf8')));
  }
  return out;
}

const snaps = await load(latest);
const pathOf = (u, origin) => (u.startsWith(origin) ? u.slice(origin.length) || '/' : u);
const gscOk = (g) => g && !g.skipped && g.totals;

// ---------- resumen: una fila por país ----------
const resumen = snaps.map((s) => {
  const g = s.gsc;
  const origin = (s.psi || []).find((r) => r.fieldOrigin)?.fieldOrigin;
  const bots = Object.values(s.robots?.bots || {});
  const row = {
    site: s.site.id,
    pais: s.site.name.replace('Bsale ', ''),
    sitio: s.site.origin,
    fecha: s.date,
    urlsSitemap: s.summary.sitemapUrls,
    urlsAuditadas: s.summary.audited,
    errores: s.summary.errors4xx5xx,
    conJsonLd: s.summary.withJsonLd,
    respuestaMs: s.summary.avgResponseMs,
    alta: s.summary.issuesBySeverity.alta,
    media: s.summary.issuesBySeverity.media,
    baja: s.summary.issuesBySeverity.baja,
    botsBloqueados: bots.filter((b) => b.blockedPaths?.length).length,
    llmsTxt: s.llms?.status === 200 ? 'disponible' : `error ${s.llms?.status ?? ''}`.trim(),
    origenLcpMs: origin?.LCP?.p75 ?? null,
    origenInpMs: origin?.INP?.p75 ?? null,
    origenCls: origin?.CLS?.p75 != null ? origin.CLS.p75 / 100 : null,
    gscEstado: gscOk(g) ? 'ok' : g?.skipped ? 'sin acceso' : 'sin datos',
    gscDesde: null, gscHasta: null,
    clics: null, clicsPrev: null, impresiones: null, impresionesPrev: null,
    ctr: null, ctrPrev: null, posicion: null, posicionPrev: null,
    clicsMarca: null, marcaAproximada: null,
    clicsAA: null, impresionesAA: null, posicionAA: null, clicsMarcaAA: null,
    clicsSemana: null, clicsSemanaAA: null,
  };
  if (gscOk(g)) {
    const t = g.totals;
    // Si el monitor ya calcula los clics de marca sobre todas las consultas, se usa ese dato;
    // si no, se aproxima con las consultas principales (es un mínimo).
    const brandFromTop = (g.topQueries || []).filter((q) => isBrand(q.key)).reduce((a, q) => a + q.clicks, 0);
    Object.assign(row, {
      gscDesde: g.period.startDate, gscHasta: g.period.endDate,
      clics: t.clicks, clicsPrev: t.clicksPrev, impresiones: t.impressions, impresionesPrev: t.impressionsPrev,
      ctr: t.ctr, ctrPrev: t.ctrPrev, posicion: t.position, posicionPrev: t.positionPrev,
      clicsMarca: t.brandClicks ?? brandFromTop,
      marcaAproximada: t.brandClicks == null,
    });
    const y = g.yearAgo;
    if (y && !y.skipped) {
      Object.assign(row, {
        clicsAA: y.clicks, impresionesAA: y.impressions, posicionAA: y.position, clicsMarcaAA: y.brandClicks,
        clicsSemana: y.week.clicks, clicsSemanaAA: y.weekYearAgo.clicks,
      });
    }
  }
  return row;
});

// ---------- problemas: una fila por problema ----------
const problemas = snaps.flatMap((s) =>
  s.issues.map((i) => ({
    site: s.site.id,
    severidad: i.severity,
    codigo: i.code,
    tipo: LABELS[i.code] || i.code,
    ruta: pathOf(i.url, s.site.origin),
    url: i.url,
    detalle: i.detail,
  }))
);

// ---------- rendimiento: páginas clave (PageSpeed, móvil) ----------
const cat = (m) => (m ? { FAST: 'bueno', AVERAGE: 'mejorable', SLOW: 'malo' }[m.category] || null : null);
const rendimiento = snaps.flatMap((s) =>
  (s.psi || []).map((r) => ({
    site: s.site.id,
    pagina: pathOf(r.url, s.site.origin),
    url: r.url,
    lighthouse: r.score ?? null,
    labLcpMs: r.lab?.LCP != null ? Math.round(r.lab.LCP) : null,
    labCls: r.lab?.CLS != null ? Math.round(r.lab.CLS * 1000) / 1000 : null,
    labTbtMs: r.lab?.TBT != null ? Math.round(r.lab.TBT) : null,
    campoLcpMs: r.fieldPage?.LCP?.p75 ?? null, campoLcp: cat(r.fieldPage?.LCP),
    campoInpMs: r.fieldPage?.INP?.p75 ?? null, campoInp: cat(r.fieldPage?.INP),
    campoCls: r.fieldPage?.CLS?.p75 != null ? r.fieldPage.CLS.p75 / 100 : null, campoClsCat: cat(r.fieldPage?.CLS),
    error: r.error || null,
  }))
);

// ---------- Search Console: consultas y páginas ----------
const consultas = [];
const paginas = [];
for (const s of snaps) {
  const g = s.gsc;
  if (!gscOk(g)) continue;
  const q = (lista, rows) => rows.forEach((r) => consultas.push({
    site: s.site.id, lista, consulta: r.key, marca: isBrand(r.key),
    clics: r.clicks, clicsPrev: r.clicksPrev, impresiones: r.impressions, ctr: r.ctr, posicion: r.position, posicionPrev: r.positionPrev,
  }));
  q('top', g.topQueries || []);
  q('oportunidad', g.opportunities || []);
  q('pierde', g.losers || []);
  const p = (lista, rows) => rows.forEach((r) => paginas.push({
    site: s.site.id, lista, ruta: pathOf(r.key, s.site.origin), url: r.key,
    clics: r.clicks, clicsPrev: r.clicksPrev, impresiones: r.impressions, ctr: r.ctr, posicion: r.position, posicionPrev: r.positionPrev,
  }));
  p('top', g.topPages || []);
  p('pierde', g.pageLosers || []);
}

// ---------- rastreo para IA ----------
const rastreo = snaps.flatMap((s) =>
  Object.entries(s.robots?.bots || {}).map(([bot, b]) => ({
    site: s.site.id, bot, permitido: !b.blockedPaths?.length, bloqueadas: (b.blockedPaths || []).join(', ') || null,
  }))
);

// ---------- historial: una fila por ejecución y país ----------
const avg = (xs) => { const v = xs.filter((x) => typeof x === 'number'); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
const historial = [];
for (const d of days) {
  for (const s of await load(d)) {
    const t = gscOk(s.gsc) ? s.gsc.totals : null;
    historial.push({
      fecha: d, site: s.site.id,
      alta: s.summary.issuesBySeverity.alta, media: s.summary.issuesBySeverity.media, baja: s.summary.issuesBySeverity.baja,
      clics: t?.clicks ?? null, impresiones: t?.impressions ?? null, posicion: t?.position ?? null,
      clicsMarca: t?.brandClicks ?? null,
      clicsSinMarca: t && t.brandClicks != null ? t.clicks - t.brandClicks : null,
      conJsonLd: s.summary.withJsonLd ?? null,
      lighthouseProm: avg((s.psi || []).map((x) => x.score)),
      lcpOrigenMs: (s.psi || []).find((x) => x.fieldOrigin?.LCP)?.fieldOrigin.LCP.p75 ?? null,
      inpOrigenMs: (s.psi || []).find((x) => x.fieldOrigin?.INP)?.fieldOrigin.INP.p75 ?? null,
    });
  }
}

// ---------- mensual: clics por mes (16 meses de Search Console) del último monitoreo ----------
const mensual = snaps.flatMap((s) =>
  (s.gsc?.yearAgo?.monthly || []).map((m) => ({
    site: s.site.id, mes: m.mes, anio: +m.mes.slice(0, 4), numMes: +m.mes.slice(5, 7),
    clics: m.clicks, impresiones: m.impressions, posicion: m.position, completo: m.complete,
  }))
);

const meta = (descripcion) => [
  { label: 'Qué es', value: descripcion },
  { label: 'Ejecución', value: latest },
  { label: 'Origen', value: `data/${latest}/*.json del repositorio bsale-seo-monitor` },
  { label: 'dashboard-data.mjs', value: SELF, type: 'code', lang: 'javascript' },
];

const tables = {
  resumen: [resumen, 'Una fila por país: auditoría técnica, Core Web Vitals del origen (CrUX) y Search Console de los últimos 28 días frente a los 28 anteriores y al mismo período del año anterior.'],
  problemas: [problemas, 'Cada problema detectado por la auditoría técnica, con su severidad.'],
  rendimiento: [rendimiento, 'PageSpeed Insights móvil de las páginas clave: Lighthouse (laboratorio) y usuarios reales (CrUX, si la página tiene tráfico suficiente).'],
  consultas: [consultas, 'Consultas de Search Console: top por clics, oportunidades (posición 4–15 con 100+ impresiones) y las que más clics perdieron.'],
  paginas: [paginas, 'Páginas de Search Console: top por clics y las que más clics perdieron.'],
  rastreo: [rastreo, 'Bots de buscadores e IA revisados en robots.txt, por país.'],
  mensual: [mensual, 'Clics, impresiones y posición por mes de los últimos 16 meses, para comparar cada mes con el mismo del año anterior.'],
  historial: [historial, 'Resumen de cada ejecución guardada, para ver la tendencia semana a semana.'],
};

await mkdir(OUT, { recursive: true });
for (const [name, [rows, desc]] of Object.entries(tables)) {
  await writeFile(join(OUT, `${name}.json`), JSON.stringify({ rows, meta: meta(desc) }));
  console.log(`${name}.json: ${rows.length} filas`);
}
