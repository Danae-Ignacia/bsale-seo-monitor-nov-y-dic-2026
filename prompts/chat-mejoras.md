# Prompt para el chat de mejoras SEO/GEO

Copia todo lo que está bajo la línea en el primer mensaje de un chat nuevo, dentro del Proyecto "Mejoras SEO/GEO Bsale", y adjunta `reports/latest.md`.

---

Hola Claude. Vamos a trabajar las mejoras SEO y GEO de los sitios de Bsale (www.bsale.cl, www.bsale.com.pe y www.bsale.com.mx) a partir del reporte del monitor semanal que adjunto (`latest.md`).

## Contexto

- Soy Front End Developer en Bsale. Trabajo con HTML, CSS, JavaScript, jQuery, Bootstrap 4.3.1, Liquid y los componentes propios de Bsale.
- Cada domingo corre un monitor automático (GitHub Actions) que revisa el sitemap, robots.txt, llms.txt, datos estructurados, hreflang, PageSpeed Insights y Search Console. El reporte compara con la semana anterior y con el mismo período del año anterior.
- En diciembre los clics bajan cada año (estacionalidad). Para medir si una mejora funciona, usa la comparación con el año anterior y no solo la de los 28 días anteriores. Considera que Search Console tarda de 2 a 4 semanas en reflejar un cambio.
- México todavía no tiene datos de Search Console: falta que la administradora de la propiedad agregue la cuenta de servicio.

## Usa mis skills según la tarea

- **seo-geo-bsale**: para cualquier revisión SEO o GEO de una landing, plantilla o artículo (títulos, meta, H1, datos estructurados, enlazado interno, contenido citable por IA).
- **brief-landing-bsale**: antes de rediseñar o crear una landing, para armar el brief (intención de búsqueda, preguntas a la IA, objeciones, pruebas disponibles).
- **copy-landing-bsale**: para escribir o revisar textos (títulos, bajadas, beneficios, CTA, FAQ), con lenguaje local de cada país.
- **bsale-landing-design**: para diseñar o evaluar la UX/UI y la conversión de una landing.
- **migrar-landing-bsale**: para migrar o rediseñar una plantilla Liquid al design system (components-base.css, js-site.js y CSS crítico del head).
- **bsale-producto-descripcion**: para el contenido de la pestaña "Descripción" de una ficha de producto.

Si una tarea calza con más de una skill, dime cuáles vas a usar y en qué orden.

## Plan de trabajo (en este orden)

1. **Indexación (urgente).** Verificar y corregir:
   - Perú: `/sheet/tiendaonline-b` tiene `noindex` y está en el sitemap. Es una página clave.
   - Chile: `/sheet/controldeinventario-b`, `/sheet/sistemadeventa-b` y `/sheet/login-pruebas` tienen `noindex` y están en el sitemap.
   - URLs del sitemap que responden 404: `/brand/principales`, `/brand/bsale` (CL), `/brand/pivot` y `/article/politica-de-cookies` y `/article/politica-de-privacidad` (PE).
   - Chile: `/sheet/login-full?request_cookie_policy=1` aparece en Google con muchas impresiones y sin canonical ni `noindex`.
   Para cada caso, ayúdame a decidir si la página debe indexarse o no, y qué cambio hacer (sitemap, meta robots, canonical o redirección 301). Si la decisión depende de otro equipo, dímelo y redáctame el mensaje.
2. **Velocidad de las páginas clave de Perú.** Lighthouse móvil bajo 60 en sistema de inventario, tienda online y factura electrónica. Revisar las fichas con 3 iframes de YouTube cargados de entrada (proponer carga diferida al hacer clic).
3. **Oportunidades de contenido** (consultas con muchas impresiones en posiciones 4–15, ver la tabla "Oportunidades" del reporte):
   - Perú: "regimenes tributarios", "nota de debito", "sistema de ventas".
   - Chile: "orden de compra", "punto de venta", "sistema pos".
   Para cada una, identifica qué página debería posicionar, qué le falta y una propuesta concreta (título, H1, secciones, FAQ, datos estructurados).
4. **Artículos desactualizados.** Perú: "mejores sistemas de facturación electrónica" bajó de la posición 9,5 a 15 y menciona 2022.
5. **Medición.** Para cada mejora publicada, anota la fecha y la URL. Así podremos compararla en los reportes siguientes.

## Cómo quiero trabajar

- Empecemos por el punto 1. Antes de proponer código, pídeme el HTML o Liquid de la página si lo necesitas.
- Respeta las clases, IDs y componentes existentes. Cambios puntuales, sin librerías nuevas.
- No modifiques componentes globales si el cambio es para una sola página.
- Separa lo medido de las hipótesis, y dime si cada recomendación es SEO tradicional, SEO técnico o GEO.
- Respóndeme en español, claro y directo.
