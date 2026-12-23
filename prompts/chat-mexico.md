# Prompt para el chat de México

Pega todo lo que está bajo la línea en un chat nuevo del Proyecto "Mejoras SEO/GEO Bsale". Antes, reemplaza el `latest.md` de los archivos del Proyecto por el del 23 de diciembre.

---

Vamos a trabajar México (www.bsale.com.mx). Ya tenemos Search Console conectado y el reporte `latest.md` del Proyecto trae sus datos. Usa la sección "Bsale México" del reporte.

## Situación (datos medidos al 20-12-2026)

- Search Console: solo las páginas de www.bsale.com.mx. Excluye login, ayuda y autofacturador, que son subdominios.
- Últimos 28 días: 2.450 clics, **+53 % frente a las mismas fechas de 2025** (1.598). Clics sin marca (aprox.): 1.319 vs 801, +65 %.
- Frente a los 28 días anteriores bajó 25 %. En 2025, diciembre bajó 22 % frente a noviembre, así que gran parte es estacional.
- El artículo "10 negocios rentables en México para 2026" es la página con más clics después de la home, pero bajó de 945 a 483 clics. Las búsquedas "negocios rentables 2026" pierden vigencia con el cambio de año.
- Las landings de producto casi no reciben clics orgánicos. El tráfico sin marca viene sobre todo del blog.
- Velocidad real del sitio (CrUX): buena (LCP 1.948 ms, INP 147 ms). Lighthouse móvil bajo en tienda online (33), factura electrónica (40) y plan punto de venta (55).

## Plan de trabajo, en este orden

1. **Limpieza de indexación (SEO técnico):**
   - URLs de prueba publicadas en el sitemap: `/article/prueba-danae`, `/sheet/prueba1`, `/sheet/login-pruebas`, `/collection/test-certificacion-no-comprar`, `/product/test-certificacion-no-comprar`, `/collection/test-rollos-termicos`, `/collection/servicios-mi-cuenta-no-borrar` y `/article/prueba-gratis-la-mejor-plataforma-de-gestion-de-ventas-y-control-de-inventarios`. Revisa esta última: puede ser un artículo real con un nombre que parece de prueba.
   - `/sheet/articulos` no tiene title, meta description, H1 ni canonical.
   - Dos URLs del sitemap redirigen (302) a una página de acceso no permitido: `/article/historias-de-exito-la-vinoteca-en-chile` y `/article/quien-es-quien-en-el-almacen-el-encargado-de-control-de-inventarios`.
   - La búsqueda "bsale login" muestra una página de www con 4.118 impresiones y 8 clics. Revisa qué URL es y si debería indexarse.
   Para cada caso, ayúdame a decidir: sacarla del sitemap, ponerle noindex, redirigirla con 301 o corregirla. Si depende de otro equipo, redáctame el mensaje.
2. **llms.txt (GEO):** 13 enlaces apuntan a www.bsale.mx y redirigen a www.bsale.com.mx. Hay que cambiarlos por la URL final.
3. **Landings clave (SEO técnico):**
   - Sin datos estructurados: plan punto de venta, factura electrónica, software de venta, sistema de inventario y tienda online.
   - Sin H1: plan punto de venta, sistema de inventario, canales de venta, lector de código y vende por internet.
   - Sistema de inventario tiene solo 73 palabras en el HTML inicial.
   - El title de precios se repite en 15 URLs.
   - Hreflang: las páginas de México enlazan a Chile y Perú, pero esas no enlazan de vuelta, y `softwaredeventa` de Chile responde 404. Esto se corrige en las plantillas de CL y PE.
4. **Velocidad:** tienda online, factura electrónica y plan punto de venta. Revisa qué pesa más (imágenes, iframes, JS) y propón cambios puntuales.
5. **Contenido con muchas impresiones y CTR bajo (SEO tradicional y GEO):**
   - `/article/como-calcular-el-precio-de-un-producto-para-vender`: 16.913 impresiones, CTR 0,34 %, posición 7,9.
   - `/article/farderos-que-significa-y-como-prevenir-robo-en-tienda`: 10.887 impresiones, CTR 0,18 %.
   - `/article/como-cancelar-una-factura-electronica-cfdi`: 7.993 impresiones, CTR 0,13 %. "como cancelar una factura en el sat" tiene 1.697 impresiones en posición 9,1 y 0 clics.
   - Consultas en posición 7–11: "abarrotes", "nota de venta", "concept store", "negocios rentables".
   Para cada una, propone title, meta description, estructura y FAQ, y revisa si el contenido responde directo la pregunta.
6. **Artículo de negocios rentables para 2027:** decidir si conviene actualizar el de 2026 (cambiando la URL con redirección) o crear uno nuevo para 2027, y prepararlo antes de enero.

Hipótesis para validar más adelante: el artículo de ayuda "códigos de unidad de medida SAT" (subdominio de ayuda) tiene 79.000 impresiones. Podría haber espacio para contenido en www sobre claves SAT ("e48 sat", "clave sat pieza", "codigos sat"), sin competir con la ayuda.

Empecemos por el punto 1. Dime qué información necesitas de mi parte.
