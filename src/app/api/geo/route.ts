/**
 * Proxy de geodatos con caché en memoria.
 * GET /api/geo?direccion=...            → geocodifica (Nominatim)
 * GET /api/geo?lat=..&lon=..&radio=500  → vialidades (Overpass)
 *
 * El caché en memoria sobrevive mientras viva la instancia serverless —
 * suficiente para beta. Para producción, sustituir por Vercel KV/Upstash
 * (clave: coordenada redondeada a 4 decimales + radio).
 */
import { NextRequest, NextResponse } from "next/server";

const UA = { "User-Agent": "movilidadapp-EIV/0.1 (herramienta tecnica de movilidad)" };
const cache = new Map<string, unknown>();

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  try {
    const direccion = sp.get("direccion");
    if (direccion) {
      const key = `geo:${direccion.toLowerCase().trim()}`;
      if (!cache.has(key)) {
        const r = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(direccion)}`,
          { headers: UA },
        );
        const res = (await r.json()) as { lat: string; lon: string; display_name: string }[];
        if (!res.length)
          return NextResponse.json(
            { error: "Dirección no encontrada. Proporcione coordenadas (clic derecho en Google Maps)." },
            { status: 404 },
          );
        cache.set(key, {
          lat: parseFloat(res[0].lat), lon: parseFloat(res[0].lon), nombre: res[0].display_name,
        });
      }
      return NextResponse.json(cache.get(key));
    }

    const lat = parseFloat(sp.get("lat") ?? ""), lon = parseFloat(sp.get("lon") ?? "");
    const radio = Math.min(2000, parseFloat(sp.get("radio") ?? "500"));
    if (Number.isNaN(lat) || Number.isNaN(lon))
      return NextResponse.json({ error: "Parámetros: direccion, o lat+lon(+radio)" }, { status: 400 });

    const key = `vias:${lat.toFixed(4)},${lon.toFixed(4)},${radio}`;
    if (!cache.has(key)) {
      const q = `[out:json][timeout:40];way(around:${radio * 1.25},${lat},${lon})["highway"~"motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service"];out geom tags;`;
      const r = await fetch(
        `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(q)}`,
        { headers: UA },
      );
      if (!r.ok) throw new Error(`Overpass ${r.status}`);
      const data = (await r.json()) as { elements: unknown[] };
      cache.set(key, { vias: data.elements });
    }
    return NextResponse.json(cache.get(key));
  } catch (e) {
    return NextResponse.json({ error: `Error consultando OSM: ${String(e)}` }, { status: 502 });
  }
}
