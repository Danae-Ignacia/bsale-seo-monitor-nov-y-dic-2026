#!/usr/bin/env node
// Uso: node src/run.mjs [--site cl,pe,mx] [--limit 50] [--no-psi]
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRobots } from './checks/robots.mjs';
import { checkLlms } from './checks/llms.mjs';
import { checkSitemap } from './checks/sitemap.mjs';
import { auditPages, checkHreflang } from './checks/pages.mjs';
import { checkPsi } from './checks/psi.mjs';
import { gscSession, checkGsc } from './checks/gsc.mjs';
import { normalizeUrl } from './lib/parse.mjs';
import { buildReport } from './report.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const onlySites = arg('site')?.split(',');
const limit = arg('limit') ? Number(arg('limit')) : Infinity;
const withPsi = !args.includes('--no-psi');

const cfg = JSON.parse(await readFile(join(ROOT, 'config/sites.json'), 'utf8'));
const date = new Date().toISOString().slice(0, 10);
const log = (...m) => console.log(new Date().toISOString().slice(11, 19), ...m);

async function previousSnapshot(siteId) {
  const dir = join(ROOT, 'data');
  const days = (await readdir(dir).catch(() => [])).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < date).sort();
  for (const d of days.reverse()) {
    try {
      return JSON.parse(await readFile(join(dir, d, `${siteId}.json`), 'utf8'));
    } catch {}
  }
  return null;
}

const gsc = await gscSession();
log(`Search Console: ${gsc.skipped || `${gsc.properties.length} propiedades accesibles`}`);

const snapshots = [];
for (const site of cfg.sites.filter((s) => !onlySites || onlySites.includes(s.id))) {
  log(`== ${site.name}`);
  const robots = await checkRobots(site, cfg);
  log(`robots.txt ${robots.status} · ${robots.issues.length} issues`);
  const llms = await checkLlms(site, cfg);
  log(`llms.txt ${llms.status} · ${llms.issues.length} issues`);
  const sitemap = await checkSitemap(site, cfg, robots.sitemaps);
  log(`sitemap: ${sitemap.urls.length} URLs`);

  const keyUrls = site.keyPaths.map((p) => normalizeUrl(site.origin + p));
  const keySet = new Set(keyUrls);
  const all = [...new Set([...keyUrls, ...sitemap.urls.map(normalizeUrl)])].slice(0, limit);
  const pages = await auditPages(site, cfg, all, { keyUrls: keySet, onProgress: (d, t) => log(`páginas ${d}/${t}`) });
  log(`páginas auditadas: ${pages.records.length}`);

  const keyRecords = pages.records.filter((r) => r.key && r.status === 200);
  const hreflangIssues = await checkHreflang(keyRecords, cfg);
  // Páginas clave que no están en el sitemap
  const sitemapSet = new Set(sitemap.urls.map(normalizeUrl));
  const notInSitemap = keyUrls.filter((u) => !sitemapSet.has(u) && !sitemapSet.has(u.replace(/\/$/, '')));
  const keyIssues = notInSitemap.map((u) => ({ code: 'key_not_in_sitemap', severity: 'media', url: u, detail: 'Página clave no está en el sitemap' }));

  const psi = withPsi ? await checkPsi(keyUrls) : { skipped: '--no-psi', results: [], issues: [] };
  log(`PSI: ${psi.skipped || `${psi.results.length} URLs`}`);
  const searchConsole = await checkGsc(site, gsc);
  log(`Search Console: ${searchConsole.skipped || searchConsole.property}`);

  const issues = [...robots.issues, ...llms.issues, ...sitemap.issues, ...pages.issues, ...hreflangIssues, ...keyIssues, ...psi.issues].map((i) => ({
    ...i,
    id: `${i.code}|${i.url}`,
  }));

  const snapshot = {
    site: { id: site.id, name: site.name, origin: site.origin },
    date,
    summary: {
      sitemapUrls: sitemap.urls.length,
      audited: pages.records.length,
      ok200: pages.records.filter((r) => r.status === 200).length,
      errors4xx5xx: pages.records.filter((r) => r.status >= 400 || r.status === 0).length,
      redirects: pages.records.filter((r) => r.redirects?.length).length,
      withJsonLd: pages.records.filter((r) => r.jsonLd?.some((j) => j.ok)).length,
      avgResponseMs: Math.round(pages.records.reduce((a, r) => a + (r.ms || 0), 0) / (pages.records.length || 1)),
      issuesBySeverity: ['alta', 'media', 'baja'].reduce((o, s) => ({ ...o, [s]: issues.filter((i) => i.severity === s).length }), {}),
    },
    robots: { bots: robots.bots, sitemaps: robots.sitemaps },
    llms: { status: llms.status, bytes: llms.bytes, sections: llms.sections, links: llms.links },
    psi: psi.results,
    gsc: searchConsole,
    keyPages: keyRecords.map((r) => ({
      url: r.url, title: r.title, description: r.description, h1: r.h1, wordCount: r.wordCount,
      jsonLdTypes: [...new Set(r.jsonLd.flatMap((j) => j.types || []))], hreflang: r.hreflang.map((h) => h.lang),
    })),
    issues,
  };

  const outDir = join(ROOT, 'data', date);
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, `${site.id}.json`), JSON.stringify(snapshot, null, 1));
  snapshots.push({ current: snapshot, previous: await previousSnapshot(site.id) });
}

const md = buildReport(snapshots, date);
await mkdir(join(ROOT, 'reports'), { recursive: true });
await writeFile(join(ROOT, 'reports', `${date}.md`), md);
await writeFile(join(ROOT, 'reports', 'latest.md'), md);
log(`Informe: reports/${date}.md`);
