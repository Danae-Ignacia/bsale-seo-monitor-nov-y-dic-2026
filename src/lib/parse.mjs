// Extracción liviana de señales SEO desde HTML, sin dependencias.
// Usa expresiones regulares acotadas a etiquetas del <head> y elementos simples:
// suficiente para auditoría, no reemplaza a un parser completo.

const decode = (s = '') =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, ' ')
    .trim();

function attrs(tag) {
  const out = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  const inner = tag.replace(/^<\s*[a-zA-Z0-9]+/, '').replace(/\/?>$/, '');
  let m;
  while ((m = re.exec(inner))) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '');
  return out;
}

const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];

function jsonLdTypes(node, acc = new Set()) {
  if (Array.isArray(node)) node.forEach((n) => jsonLdTypes(n, acc));
  else if (node && typeof node === 'object') {
    const t = node['@type'];
    if (t) (Array.isArray(t) ? t : [t]).forEach((x) => acc.add(String(x)));
    for (const v of Object.values(node)) if (v && typeof v === 'object') jsonLdTypes(v, acc);
  }
  return acc;
}

export function parseHtml(html, baseUrl) {
  const htmlTag = attrs((html.match(/<html\b[^>]*>/i) || [''])[0]);
  const head = (html.match(/<head\b[\s\S]*?<\/head>/i) || [html])[0];

  const titleMatch = head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const metas = tags(head, 'meta').map(attrs);
  const links = tags(head, 'link').map(attrs);
  const meta = (key) => metas.find((m) => (m.name || m.property || '').toLowerCase() === key)?.content;

  const rel = (l) => (l.rel || '').toLowerCase().split(/\s+/);
  const canonicals = links.filter((l) => rel(l).includes('canonical')).map((l) => absolutize(l.href, baseUrl));
  const hreflang = links
    .filter((l) => rel(l).includes('alternate') && l.hreflang)
    .map((l) => ({ lang: l.hreflang.toLowerCase(), href: absolutize(l.href, baseUrl) }));

  // JSON-LD
  const jsonLd = [];
  const ldRe = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = ldRe.exec(html))) {
    const raw = m[1].trim();
    try {
      const data = JSON.parse(raw);
      jsonLd.push({ ok: true, types: [...jsonLdTypes(data)] });
    } catch (err) {
      jsonLd.push({ ok: false, error: err.message.slice(0, 120), sample: raw.slice(0, 80) });
    }
  }

  const body = (html.match(/<body\b[\s\S]*<\/body>/i) || [html])[0];
  const h1 = (body.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/gi) || []).map((h) => decode(h.replace(/<[^>]+>/g, ' ')));
  const h2Count = (body.match(/<h2\b/gi) || []).length;

  const text = decode(
    body
      .replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
  const wordCount = text ? text.split(' ').filter((w) => /[a-záéíóúñü0-9]/i.test(w)).length : 0;

  const imgs = tags(body, 'img').map(attrs);
  const imgNoAlt = imgs.filter((i) => !('alt' in i)).length;
  const imgNoDims = imgs.filter((i) => !(i.width && i.height) && !/aspect-ratio/i.test(i.style || '')).length;

  return {
    lang: htmlTag.lang || '',
    title: titleMatch ? decode(titleMatch[1].replace(/<[^>]+>/g, '')) : null,
    description: meta('description') ?? null,
    robotsMeta: (meta('robots') || '').toLowerCase(),
    canonicals,
    hreflang,
    og: { title: meta('og:title') || null, description: meta('og:description') || null, image: meta('og:image') || null },
    h1,
    h2Count,
    wordCount,
    images: { total: imgs.length, noAlt: imgNoAlt, noDimensions: imgNoDims },
    jsonLd,
  };
}

export function absolutize(href, base) {
  if (!href) return null;
  try {
    return new URL(href, base).toString();
  } catch {
    return href;
  }
}

export function normalizeUrl(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    let s = x.toString();
    if (x.pathname === '/' && !x.search) s = `${x.origin}/`;
    return s;
  } catch {
    return u;
  }
}
