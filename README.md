# MovilidadApp — Estudios de Impacto Vial

Plataforma para elaborar estudios de impacto vial (EIV): captura de aforos en
campo, cálculo de indicadores (VHMD, FHP, composición, equivalentes),
planimetría automática (diagrama de flujos + plano OSM) y documento Word
redactado con IA (Claude Sonnet 4.6).

## Principio de diseño

**La IA nunca calcula ni dibuja.** Indicadores, diagrama y plano son código
determinista en `src/lib/core` (gratis, reproducible, testeado). La API de
Anthropic se usa en una sola ruta (`/api/redactar`) y solo para redactar,
recibiendo los números ya calculados.

## Arranque

```bash
npm install
cp .env.example .env.local   # poner tu ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000
npm test                     # verifica paridad con la versión Python validada
```

## Despliegue en Vercel

1. Push a GitHub (`git push origin main`).
2. En vercel.com → Add New Project → importar `movilidadapp`.
3. Settings → Environment Variables → `ANTHROPIC_API_KEY`.
4. Deploy. La app de captura funciona sin la key; solo "Generar estudio" la
   requiere.

## Estructura

```
src/lib/core/        cálculos y planimetría deterministas (TS puro)
  indicadores.ts     VHMD, FHP, composición, equivalentes
  diagrama.ts        SVG de flujos direccionales
  plano.ts           SVG del plano de localización (datos OSM)
src/lib/docx/        generación del .docx en el navegador
src/app/captura/     panel del estudio (proyecto, aforo, resultados, documento)
src/app/api/redactar única ruta que llama a Anthropic (caching + tool use)
src/app/api/geo      proxy Nominatim/Overpass con caché
tests/               paridad numérica con la versión Python del skill
```

## Eficiencia de la API

- Una llamada por estudio (9 secciones vía tool use, JSON estructurado).
- System prompt con `cache_control` (~90% de descuento del contexto fijo a
  partir de la 2.ª llamada).
- `usage` de cada llamada se registra en logs (`[redactar.usage]`).
- Costo estimado: ~$0.12–0.17 USD por estudio.

## Roadmap (ver plan de beta)

- [ ] Fase 2: modo mipyme (wizard con Haiku + tasas de viajes por giro)
- [ ] Persistencia en BD (Neon/Supabase) y auth
- [ ] Caché geo en Vercel KV
- [ ] PWA offline para captura en campo
- [ ] Tablero de costos API

> **Aviso**: los documentos generados son apoyo técnico; el EIV para trámite
> oficial requiere validación y firma de un responsable técnico.
