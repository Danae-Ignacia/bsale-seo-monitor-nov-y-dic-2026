# Monitoreo SEO/GEO — Bsale Chile, Perú y México

Revisa cada semana los sitios www.bsale.cl, www.bsale.com.pe y www.bsale.com.mx. Guarda un historial y genera un informe que compara cada ejecución con la anterior.

Usa solo Node.js 20+, sin dependencias.

## Qué revisa

| Área | Revisiones |
|---|---|
| Rastreo para IA | `robots.txt` para GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot, Googlebot, Bingbot y otros; `llms.txt` (estructura y estado de cada enlace) |
| Indexación | Todas las URLs del sitemap: errores 4xx/5xx, redirecciones, `noindex` en el sitemap, URLs de prueba publicadas, páginas clave fuera del sitemap |
| On-page | Title, meta description (faltantes, largo, duplicados), H1, canonical, `lang` |
| Internacional | `hreflang` de páginas clave: que el destino responda 200 y que el enlace sea recíproco |
| Datos estructurados | JSON-LD con errores de sintaxis; páginas clave sin schema; tipos presentes |
| Contenido para IA | Palabras visibles en el HTML inicial (lo que leen los crawlers que no ejecutan JS) |
| Rendimiento | LCP, INP y CLS de usuarios reales (CrUX) y Lighthouse móvil en páginas clave (requiere `PSI_API_KEY`) |

Las páginas clave de cada país se definen en `config/sites.json` → `keyPaths`.

## Uso local

```bash
node src/run.mjs                 # completo (≈2 min sin PSI)
node src/run.mjs --site mx       # un solo país
node src/run.mjs --limit 20 --no-psi   # prueba rápida
PSI_API_KEY=xxxx node src/run.mjs      # con PageSpeed Insights
```

Resultados:
- `reports/latest.md` y `reports/AAAA-MM-DD.md`: informe legible.
- `data/AAAA-MM-DD/<cl|pe|mx>.json`: datos completos, que sirven de base para comparar.

## Automatización (GitHub Actions)

`.github/workflows/monitoreo-semanal.yml` corre los lunes y guarda los resultados en el repo. También se puede ejecutar a mano desde **Actions → Monitoreo SEO/GEO semanal → Run workflow**.

### API key de PageSpeed Insights

1. Entra a https://console.cloud.google.com con la cuenta de la empresa y crea un proyecto (o usa uno existente).
2. **APIs y servicios → Biblioteca** → habilita **PageSpeed Insights API**.
3. **Credenciales → Crear credencial → Clave de API**. Restríngela solo a "PageSpeed Insights API".
4. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**, con nombre `PSI_API_KEY`.

Sin la key, el monitoreo funciona igual y solo omite Core Web Vitals.

## Análisis con Claude

`prompts/analisis-semanal.md` contiene las instrucciones para que Claude lea el informe, compare semanas y entregue un top 5 de acciones priorizadas, separando datos medidos de hipótesis.

## Próximas etapas

- **Search Console**: clics, impresiones, CTR y posición por país y página; consultas que suben o bajan; cobertura de indexación. Requiere una cuenta de servicio de Google Cloud agregada como usuario en cada propiedad.
- **Visibilidad en IA (GEO)**: un set fijo de preguntas por país, consultadas en varios modelos, para medir si se menciona a Bsale, en qué posición y con qué fuentes.

## Notas

- El crawler se identifica como `BsaleSEOMonitor/1.0`, usa hasta 3 conexiones por sitio y respeta las redirecciones.
- El parseo de HTML es liviano (sin DOM). Sirve para auditar, pero conviene confirmar un hallazgo antes de corregirlo.
