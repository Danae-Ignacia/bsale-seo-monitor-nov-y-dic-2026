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
| Search Console | Clics, impresiones, CTR y posición de los últimos 28 días frente a los 28 anteriores; consultas y páginas principales; oportunidades (posiciones 4–15 con muchas impresiones); consultas y páginas que pierden clics (requiere `GSC_SERVICE_ACCOUNT_JSON`) |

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

`.github/workflows/monitoreo-semanal.yml` corre los domingos en la noche (con respaldos el lunes y el martes si GitHub lo atrasa u omite) y guarda los resultados en el repo. También se puede ejecutar a mano desde **Actions → Monitoreo SEO/GEO semanal → Run workflow**.

### API key de PageSpeed Insights

1. Entra a https://console.cloud.google.com con la cuenta de la empresa y crea un proyecto (o usa uno existente).
2. **APIs y servicios → Biblioteca** → habilita **PageSpeed Insights API**.
3. **Credenciales → Crear credencial → Clave de API**. Restríngela solo a "PageSpeed Insights API".
4. En GitHub: **Settings → Secrets and variables → Actions → New repository secret**, con nombre `PSI_API_KEY`.

Sin la key, el monitoreo funciona igual y solo omite Core Web Vitals.

### Search Console

1. En Google Cloud Console (mismo proyecto), habilita **Google Search Console API**.
2. **IAM y administración → Cuentas de servicio → Crear**, sin roles. Luego **Claves → Agregar clave → JSON**.
3. En Search Console, para cada propiedad: **Configuración → Usuarios y permisos → Agregar usuario**, con el correo de la cuenta de servicio y permiso **Restringido**. Esto lo tiene que hacer un propietario verificado.
4. En GitHub, crea el secret `GSC_SERVICE_ACCOUNT_JSON` con el contenido completo del archivo JSON.

El monitor detecta solo si la propiedad es de dominio (`sc-domain:bsale.cl`) o de prefijo de URL. Un país sin acceso aparece como "no disponible" y el resto sigue funcionando.

## Dashboard

`node src/dashboard-data.mjs` genera `reports/dashboard/*.json` (resumen, problemas, rendimiento, consultas, páginas, rastreo e historial). El workflow los actualiza en cada ejecución y el dashboard de Claude los lee.

## Análisis con Claude

`prompts/analisis-semanal.md` contiene las instrucciones para que Claude lea el informe, compare semanas y entregue un top 5 de acciones priorizadas, separando datos medidos de hipótesis.

## Próximas etapas

- **Visibilidad en IA (GEO)**: un set fijo de preguntas por país, consultadas en varios modelos, para medir si se menciona a Bsale, en qué posición y con qué fuentes.

## Notas

- El crawler se identifica como `BsaleSEOMonitor/1.0`, usa hasta 3 conexiones por sitio y respeta las redirecciones.
- El parseo de HTML es liviano (sin DOM). Sirve para auditar, pero conviene confirmar un hallazgo antes de corregirlo.
