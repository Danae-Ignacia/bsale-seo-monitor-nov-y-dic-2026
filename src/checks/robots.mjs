import { fetchPage } from '../lib/http.mjs';

// Parser de robots.txt según RFC 9309 (agrupación por user-agent, regla más larga gana).
function parseRobots(txt) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const rawLine of txt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (key === 'sitemap') sitemaps.push(value);
      else if ((key === 'allow' || key === 'disallow') && current) current.rules.push({ type: key, path: value });
    }
  }
  return { groups, sitemaps };
}

function ruleMatches(rulePath, path) {
  if (rulePath === '') return false;
  const re = new RegExp('^' + rulePath.replace(/[.+?^${}()|[\]\\]/g, (c) => (c === '$' ? c : '\\' + c)).replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return re.test(path);
}

function isAllowed(parsed, bot, path) {
  const ua = bot.toLowerCase();
  let rules = parsed.groups.filter((g) => g.agents.includes(ua)).flatMap((g) => g.rules);
  let matchedGroup = rules.length || parsed.groups.some((g) => g.agents.includes(ua)) ? ua : '*';
  if (matchedGroup === '*') rules = parsed.groups.filter((g) => g.agents.includes('*')).flatMap((g) => g.rules);
  let best = null;
  for (const r of rules) {
    if (ruleMatches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.type === 'allow'))) best = r;
  }
  return { allowed: !best || best.type === 'allow', group: matchedGroup, rule: best ? `${best.type}: ${best.path}` : null };
}

export async function checkRobots(site, cfg) {
  const url = `${site.origin}/robots.txt`;
  const res = await fetchPage(url, { userAgent: cfg.userAgent, timeoutMs: cfg.requestTimeoutMs });
  const issues = [];
  if (res.status !== 200) {
    issues.push({ code: 'robots_unavailable', severity: 'alta', url, detail: `robots.txt respondió ${res.status || res.error}` });
    return { status: res.status, bots: {}, sitemaps: [], issues };
  }
  const parsed = parseRobots(res.body);
  const testPaths = ['/', ...site.keyPaths.filter((p) => p !== '/')];
  const bots = {};
  for (const bot of cfg.aiBots) {
    const results = testPaths.map((p) => ({ path: p, ...isAllowed(parsed, bot, p) }));
    const blocked = results.filter((r) => !r.allowed);
    bots[bot] = { group: results[0].group, blockedPaths: blocked.map((b) => b.path) };
    if (blocked.length) {
      issues.push({
        code: 'robots_bot_blocked',
        severity: 'alta',
        url: `${url}#${bot}`,
        detail: `${bot} bloqueado en: ${blocked.map((b) => `${b.path} (${b.rule})`).join(', ')}`,
      });
    }
  }
  if (!parsed.sitemaps.length) issues.push({ code: 'robots_no_sitemap', severity: 'baja', url, detail: 'robots.txt no declara Sitemap' });
  return { status: 200, bots, sitemaps: parsed.sitemaps, issues };
}
