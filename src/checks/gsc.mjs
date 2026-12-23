// Google Search Console (Search Analytics API) con cuenta de servicio, sin dependencias.
// Requiere el secret GSC_SERVICE_ACCOUNT_JSON (contenido completo del JSON de la cuenta de servicio)
// y que esa cuenta esté agregada como usuario en cada propiedad de Search Console.
import { createSign } from 'node:crypto';
import { isBrand } from '../lib/brand.mjs';

const API = 'https://www.googleapis.com/webmasters/v3';
const SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';

const b64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url({
    iss: sa.client_email,
    scope: SCOPE,
    aud: sa.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch(sa.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`Token de Google rechazado (${res.status}): ${data.error_description || data.error || 'sin detalle'}`);
  return data.access_token;
}

async function api(token, path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Search Console ${res.status}: ${data.error?.message || 'sin detalle'}`);
  return data;
}

const day = (d) => d.toISOString().slice(0, 10);
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

// Últimos 28 días con datos (Search Console tiene ~3 días de retraso) y los 28 anteriores.
function periods() {
  const end = addDays(new Date(), -3);
  const start = addDays(end, -27);
  return {
    current: { startDate: day(start), endDate: day(end) },
    previous: { startDate: day(addDays(start, -28)), endDate: day(addDays(start, -1)) },
    // Mismo período del año anterior: 364 días atrás, para comparar los mismos días de la semana.
    yoy: { startDate: day(addDays(start, -364)), endDate: day(addDays(end, -364)) },
    week: { startDate: day(addDays(end, -6)), endDate: day(end) },
    weekYoy: { startDate: day(addDays(end, -370)), endDate: day(addDays(end, -364)) },
    // Serie mensual: Search Console guarda unos 16 meses; se parte del primer mes completo disponible.
    monthly: { startDate: day(new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 15, 1))), endDate: day(end) },
  };
}

// Suma filas diarias por mes. La posición se pondera por impresiones.
function byMonth(rows, endDate) {
  const m = new Map();
  for (const r of rows) {
    const k = r.key.slice(0, 7);
    const a = m.get(k) || { mes: k, clicks: 0, impressions: 0, posW: 0, days: 0 };
    a.clicks += r.clicks; a.impressions += r.impressions; a.posW += r.position * r.impressions; a.days += 1;
    m.set(k, a);
  }
  return [...m.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1)).map((a) => {
    const [y, mo] = a.mes.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return {
      mes: a.mes, clicks: a.clicks, impressions: a.impressions,
      position: a.impressions ? round(a.posW / a.impressions) : null,
      days: a.days, complete: a.days >= daysInMonth && endDate >= `${a.mes}-${String(daysInMonth).padStart(2, '0')}`,
    };
  });
}

async function query(token, property, range, dimensions, rowLimit = 1000, filter = null) {
  const data = await api(token, `/sites/${encodeURIComponent(property)}/searchAnalytics/query`, {
    ...range,
    dimensions,
    rowLimit,
    dataState: 'final',
    ...(filter ? { dimensionFilterGroups: [{ filters: [filter] }] } : {}),
  });
  return (data.rows || []).map((r) => ({
    key: r.keys?.[0] ?? 'total',
    clicks: r.clicks,
    impressions: r.impressions,
    ctr: r.ctr,
    position: r.position,
  }));
}

const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

function withDelta(current, previous) {
  const prev = new Map(previous.map((r) => [r.key, r]));
  return current.map((r) => {
    const p = prev.get(r.key);
    return {
      key: r.key,
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: round(r.ctr * 100, 2),
      position: round(r.position),
      clicksPrev: p?.clicks ?? 0,
      positionPrev: p ? round(p.position) : null,
    };
  });
}

// Abre la sesión una vez para todos los sitios.
export async function gscSession() {
  const raw = process.env.GSC_SERVICE_ACCOUNT_JSON;
  if (!raw) return { skipped: 'Sin GSC_SERVICE_ACCOUNT_JSON' };
  let sa;
  try {
    sa = JSON.parse(raw);
  } catch {
    return { skipped: 'GSC_SERVICE_ACCOUNT_JSON no es un JSON válido (pega el contenido completo del archivo)' };
  }
  try {
    const token = await getAccessToken(sa);
    const { siteEntry = [] } = await api(token, '/sites');
    return { token, email: sa.client_email, properties: siteEntry.map((s) => s.siteUrl) };
  } catch (err) {
    return { skipped: err.message };
  }
}

export async function checkGsc(site, session) {
  if (session.skipped) return { skipped: session.skipped };
  const host = new URL(site.origin).host;
  const bare = host.replace(/^www\./, '');
  // Prefiere la propiedad de dominio (incluye todas las variantes) y si no, la de prefijo de URL.
  const candidates = [`sc-domain:${bare}`, `${site.origin}/`, `https://${bare}/`];
  const property = candidates.find((c) => session.properties.includes(c));
  if (!property) {
    return { skipped: `La cuenta de servicio no tiene acceso a ${bare} en Search Console (agrega ${session.email} como usuario de la propiedad)` };
  }
  try {
    const { current, previous, yoy, week, weekYoy, monthly } = periods();
    // Una propiedad de dominio incluye subdominios (login, ayuda, autofacturador...).
    // Se filtra al sitio público para que los números sean comparables con las propiedades de prefijo.
    const filter = property.startsWith('sc-domain:')
      ? { dimension: 'page', operator: 'includingRegex', expression: '^' + site.origin.replace(/[.]/g, '\\.') + '/' }
      : null;
    const q = (range, dims, limit = 1000) => query(session.token, property, range, dims, limit, filter);
    const [totCur, totPrev, qCur, qPrev, pCur, pPrev] = await Promise.all([
      q(current, []),
      q(previous, []),
      q(current, ['query']),
      q(previous, ['query']),
      q(current, ['page']),
      q(previous, ['page']),
    ]);
    // Comparativo con el año anterior (aparte: si falla, no bloquea el resto)
    let yearAgo = null;
    try {
      const [tY, qY, wC, wY, daily] = await Promise.all([
        q(yoy, []),
        q(yoy, ['query']),
        q(week, []),
        q(weekYoy, []),
        q(monthly, ['date'], 25000),
      ]);
      const ty = tY[0];
      yearAgo = {
        period: yoy,
        clicks: ty?.clicks ?? 0, impressions: ty?.impressions ?? 0,
        ctr: ty ? round(ty.ctr * 100, 2) : null, position: ty ? round(ty.position) : null,
        brandClicks: qY.filter((q) => isBrand(q.key)).reduce((a, q) => a + q.clicks, 0),
        week: { period: week, clicks: wC[0]?.clicks ?? 0, impressions: wC[0]?.impressions ?? 0, position: wC[0] ? round(wC[0].position) : null },
        weekYearAgo: { period: weekYoy, clicks: wY[0]?.clicks ?? 0, impressions: wY[0]?.impressions ?? 0, position: wY[0] ? round(wY[0].position) : null },
        monthly: byMonth(daily, current.endDate),
      };
    } catch (err) {
      yearAgo = { skipped: err.message };
    }
    const t = totCur[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const tp = totPrev[0] || { clicks: 0, impressions: 0, ctr: 0, position: 0 };
    const queries = withDelta(qCur, qPrev);
    const pages = withDelta(pCur, pPrev);

    // Oportunidades: muchas impresiones, posición 4–15 y CTR bajo ("a un paso de la primera página/top 3").
    const opportunities = queries
      .filter((q) => q.impressions >= 100 && q.position >= 4 && q.position <= 15)
      .sort((a, b) => b.impressions - a.impressions)
      .slice(0, 10);
    const losers = queries
      .map((q) => ({ ...q, delta: q.clicks - q.clicksPrev }))
      .filter((q) => q.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 10);
    const pageLosers = pages
      .map((p) => ({ ...p, delta: p.clicks - p.clicksPrev }))
      .filter((p) => p.delta < 0)
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 10);

    return {
      property,
      filteredTo: filter ? site.origin : null,
      period: current,
      previousPeriod: previous,
      totals: {
        clicks: t.clicks, impressions: t.impressions, ctr: round(t.ctr * 100, 2), position: round(t.position),
        clicksPrev: tp.clicks, impressionsPrev: tp.impressions, ctrPrev: round(tp.ctr * 100, 2), positionPrev: round(tp.position),
        // Clics de búsquedas de marca sobre las 1.000 consultas principales del período.
        brandClicks: qCur.filter((q) => isBrand(q.key)).reduce((a, q) => a + q.clicks, 0),
        brandClicksPrev: qPrev.filter((q) => isBrand(q.key)).reduce((a, q) => a + q.clicks, 0),
      },
      yearAgo,
      topQueries: queries.sort((a, b) => b.clicks - a.clicks).slice(0, 15),
      topPages: pages.sort((a, b) => b.clicks - a.clicks).slice(0, 15),
      opportunities,
      losers,
      pageLosers,
    };
  } catch (err) {
    return { skipped: err.message };
  }
}
