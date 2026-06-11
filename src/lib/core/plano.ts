/**
 * Plano de localización (SVG) a partir de vialidades de OpenStreetMap.
 * Los datos llegan vía /api/geo (proxy con caché de Nominatim/Overpass);
 * aquí solo se dibuja: jerarquía vial por color/grosor, predio, radio de
 * influencia, norte y barra de escala. Port de plano_localizacion.py.
 */

export interface ViaOSM {
  tags?: { highway?: string; name?: string };
  geometry?: { lat: number; lon: number }[];
}

const ESTILO: Record<string, [string, number, number]> = {
  motorway: ["#c0392b", 5.5, 6], trunk: ["#c0392b", 5, 6],
  primary: ["#e8a33d", 4.5, 5], secondary: ["#e3c000", 3.8, 4],
  tertiary: ["#999999", 3, 3], residential: ["#bbbbbb", 1.9, 2],
  unclassified: ["#bbbbbb", 1.7, 2], living_street: ["#cccccc", 1.5, 2],
  service: ["#dddddd", 1, 1],
};

export function generarPlanoSVG(
  lat: number, lon: number, radio: number, vias: ViaOSM[],
  titulo = "Plano de localización y área de influencia", etiqueta = "PREDIO",
): string {
  const SZ = 900, lim = radio * 1.15;
  const mlat = 111320, mlon = 111320 * Math.cos((lat * Math.PI) / 180);
  // proyección local en metros → coordenadas SVG (y invertida)
  const px = (la: number, lo: number): [number, number] => [
    (SZ / 2) * (1 + ((lo - lon) * mlon) / lim),
    (SZ / 2) * (1 - ((la - lat) * mlat) / lim),
  ];
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");

  const capas: { z: number; el: string }[] = [];
  const etiquetas: string[] = [];
  const nombresPuestos = new Set<string>();

  for (const w of vias) {
    const hw = w.tags?.highway ?? "residential";
    const [color, lw, z] = ESTILO[hw] ?? ["#cccccc", 1.5, 1];
    const g = w.geometry ?? [];
    if (g.length < 2) continue;
    const pts = g.map((p) => px(p.lat, p.lon));
    capas.push({
      z,
      el: `<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" fill="none" stroke="${color}" stroke-width="${lw}" stroke-linecap="round"/>`,
    });
    const nom = w.tags?.name;
    if (nom && ["primary", "secondary", "trunk", "tertiary"].includes(hw) && !nombresPuestos.has(nom)) {
      const i = Math.floor(pts.length / 2);
      const [mx, my] = pts[i];
      if (mx > SZ * 0.06 && mx < SZ * 0.94 && my > SZ * 0.06 && my < SZ * 0.94) {
        const [ax, ay] = pts[Math.max(0, i - 1)];
        const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
        let ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
        if (ang > 90) ang -= 180;
        if (ang < -90) ang += 180;
        etiquetas.push(`<text x="${mx.toFixed(0)}" y="${(my - 4).toFixed(0)}" font-size="11" fill="#333" text-anchor="middle" transform="rotate(${ang.toFixed(0)} ${mx.toFixed(0)} ${my.toFixed(0)})" style="paint-order:stroke" stroke="#fff" stroke-width="3" stroke-opacity="0.6">${esc(nom)}</text>`);
        nombresPuestos.add(nom);
      }
    }
  }
  capas.sort((a, b) => a.z - b.z);

  const rPx = (radio / lim) * (SZ / 2);
  const escMetros = radio <= 600 ? 100 : 200;
  const escPx = (escMetros / lim) * (SZ / 2);

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SZ} ${SZ + 70}" font-family="Segoe UI, Arial, sans-serif">`,
    `<rect width="${SZ}" height="${SZ + 70}" fill="#ffffff"/>`,
    `<text x="${SZ / 2}" y="28" font-size="17" font-weight="bold" text-anchor="middle" fill="#1a3a5c">${esc(titulo)}</text>`,
    `<g transform="translate(0,40)"><clipPath id="mapa"><rect width="${SZ}" height="${SZ - 40}"/></clipPath><g clip-path="url(#mapa)">`,
    ...capas.map((c) => c.el),
    ...etiquetas,
    `<circle cx="${SZ / 2}" cy="${(SZ - 40) / 2}" r="${rPx.toFixed(0)}" fill="none" stroke="#1a3a5c" stroke-width="2.4" stroke-dasharray="10 8"/>`,
    `<text x="${SZ / 2}" y="${((SZ - 40) / 2 + rPx + 20).toFixed(0)}" font-size="12" text-anchor="middle" fill="#1a3a5c">Área de influencia r = ${radio.toFixed(0)} m</text>`,
    `<path transform="translate(${SZ / 2},${(SZ - 40) / 2})" d="M0,-16 L10,10 L0,4 L-10,10 z" fill="#c0392b" stroke="#fff" stroke-width="1.4"/>`,
    `<text x="${SZ / 2 + 16}" y="${(SZ - 40) / 2 - 10}" font-size="13" font-weight="bold" fill="#c0392b">${esc(etiqueta)}</text>`,
    `<g transform="translate(${SZ - 60},70)"><circle r="24" fill="#fff" stroke="#333"/><path d="M0,-16 L6,8 L0,3 L-6,8 z" fill="#1a3a5c"/><text y="40" font-size="12" text-anchor="middle" font-weight="bold">N</text></g>`,
    `<line x1="40" y1="${SZ - 70}" x2="${(40 + escPx).toFixed(0)}" y2="${SZ - 70}" stroke="#222" stroke-width="5"/>`,
    `<text x="${(40 + escPx / 2).toFixed(0)}" y="${SZ - 80}" font-size="12" text-anchor="middle">${escMetros} m</text>`,
    `</g></g>`,
    `<text x="${SZ / 2}" y="${SZ + 58}" font-size="10" text-anchor="middle" fill="#666">Fuente: elaboración propia con datos de OpenStreetMap (© colaboradores de OSM).</text>`,
    `</svg>`,
  ].join("\n");
}
