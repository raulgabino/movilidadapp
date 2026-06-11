/**
 * Diagrama de flujos direccionales (SVG) — port de scripts/diagrama_flujos.py.
 * Geometría: el acceso N entra desde arriba por su carril derecho (x=CX+55);
 * S, E y O son rotaciones de 90°. Grosor proporcional al volumen, etiquetas
 * sobre el trazo dibujadas al final para que nada las tape.
 */
import { ACCESOS, MOVS, type Acceso, type Indicadores, type Movimiento } from "./tipos";

const W = 860, H = 860, CX = 430, CY = 430, CALLE = 120;
type Pt = [number, number];

const rot = ([px, py]: Pt, ang: number): Pt => {
  const a = (ang * Math.PI) / 180;
  const dx = px - CX, dy = py - CY;
  return [CX + dx * Math.cos(a) - dy * Math.sin(a), CY + dx * Math.sin(a) + dy * Math.cos(a)];
};
const grosor = (v: number, vmax: number) =>
  vmax <= 0 || v <= 0 ? 1.5 : 2 + 7 * Math.sqrt(v / vmax);
const bezier = (p0: Pt, p1: Pt, p2: Pt, t: number): Pt => {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
};

function flecha(p: Pt[], w: number, color: string, etiqueta: number | null,
  curva: boolean, tLabel: number): [string, string] {
  const d = curva && p.length === 3
    ? `M ${p[0][0].toFixed(0)} ${p[0][1].toFixed(0)} Q ${p[1][0].toFixed(0)} ${p[1][1].toFixed(0)} ${p[2][0].toFixed(0)} ${p[2][1].toFixed(0)}`
    : "M " + p.map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`).join(" L ");
  const path = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w.toFixed(1)}" marker-end="url(#pt)" opacity="0.8"/>`;
  let lab = "";
  if (etiqueta !== null) {
    const [lx, ly] = curva && p.length === 3
      ? bezier(p[0], p[1], p[2], tLabel)
      : [p[0][0] + tLabel * (p[p.length - 1][0] - p[0][0]), p[0][1] + tLabel * (p[p.length - 1][1] - p[0][1])];
    const wbox = 14 + 8.5 * String(etiqueta).length;
    lab = `<rect x="${(lx - wbox / 2).toFixed(0)}" y="${(ly - 10).toFixed(0)}" width="${wbox.toFixed(0)}" height="19" rx="4" fill="#fff" stroke="${color}" stroke-width="1.2" opacity="0.96"/>` +
      `<text x="${lx.toFixed(0)}" y="${(ly + 4).toFixed(0)}" font-size="13" font-weight="bold" text-anchor="middle" fill="#222">${etiqueta}</text>`;
  }
  return [path, lab];
}

export function generarDiagramaSVG(
  ind: Indicadores,
  vias: Record<Acceso, string>,
  usarHmd = true,
): string {
  const vols = usarHmd ? ind.movHmd : ind.movTotal;
  let vmax = 0;
  for (const [a] of ACCESOS) for (const [m] of MOVS)
    vmax = Math.max(vmax, vols[a as Acceso][m as Movimiento]);

  const s: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif">`,
    `<defs><marker id="pt" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="14" refX="13" refY="7" orient="auto"><path d="M0,0 L16,7 L0,14 z" fill="#333"/></marker></defs>`,
    `<rect width="${W}" height="${H}" fill="#fafbfc"/>`,
    `<rect x="${CX - CALLE}" y="0" width="${2 * CALLE}" height="${H}" fill="#e8eaed" stroke="#c5c9ce"/>`,
    `<rect x="0" y="${CY - CALLE}" width="${W}" height="${2 * CALLE}" fill="#e8eaed" stroke="#c5c9ce"/>`,
    `<rect x="${CX - CALLE}" y="${CY - CALLE}" width="${2 * CALLE}" height="${2 * CALLE}" fill="#eef0f2"/>`,
    `<line x1="${CX}" y1="0" x2="${CX}" y2="${H}" stroke="#fff" stroke-width="2" stroke-dasharray="14 12"/>`,
    `<line x1="0" y1="${CY}" x2="${W}" y2="${CY}" stroke="#fff" stroke-width="2" stroke-dasharray="14 12"/>`,
  ];

  const colores: Record<Acceso, string> = { N: "#1a3a5c", S: "#c0392b", E: "#2e8b57", O: "#8e44ad" };
  const rotaciones: Record<Acceso, number> = { N: 0, E: 90, S: 180, O: 270 };
  const xl = CX + 55, y0 = 110, fin = 150;

  const movs: { v: number; path: string; lab: string }[] = [];
  for (const [a] of ACCESOS) {
    const acc = a as Acceso, ang = rotaciones[acc], c = colores[acc];
    const [vF, vI, vD, vU] = MOVS.map(([m]) => vols[acc][m as Movimiento]);
    if (vF) {
      const [path, lab] = flecha([rot([xl, y0], ang), rot([xl, H - y0 + 30], ang)],
        grosor(vF, vmax), c, vF, false, 0.74);
      movs.push({ v: vF, path, lab });
    }
    if (vD) {
      const [path, lab] = flecha([rot([xl, y0 + 35], ang), rot([xl, CY - 55], ang), rot([CX - CALLE - fin, CY - 55], ang)],
        grosor(vD, vmax), c, vD, true, 0.82);
      movs.push({ v: vD, path, lab });
    }
    if (vI) {
      const [path, lab] = flecha([rot([xl, y0 + 20], ang), rot([xl, CY + 55], ang), rot([CX + CALLE + fin, CY + 55], ang)],
        grosor(vI, vmax), c, vI, true, 0.82);
      movs.push({ v: vI, path, lab });
    }
    if (vU) {
      const [path, lab] = flecha([rot([xl, y0 + 55], ang), rot([CX, CY - 20], ang), rot([CX - 55, y0 + 55], ang)],
        Math.max(1.5, grosor(vU, vmax) * 0.7), c, vU, true, 0.5);
      movs.push({ v: vU, path, lab });
    }
  }
  movs.sort((x, y) => y.v - x.v);
  s.push(...movs.map((m) => m.path), ...movs.map((m) => m.lab));

  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const etq = (x: number, y: number, titulo: string, sub: string) =>
    s.push(`<g><text x="${x}" y="${y}" font-size="19" font-weight="bold" text-anchor="middle" fill="#1a3a5c">${titulo}</text><text x="${x}" y="${y + 18}" font-size="13" text-anchor="middle" fill="#555">${esc(sub || "")}</text></g>`);
  etq(CX, 28, "ACCESO NORTE", vias.N);
  etq(CX, H - 36, "ACCESO SUR", vias.S);
  etq(W - 90, CY - CALLE - 24, "ACCESO ESTE", vias.E);
  etq(90, CY - CALLE - 24, "ACCESO OESTE", vias.O);
  s.push(`<g transform="translate(54,${H - 130})"><circle r="26" fill="#fff" stroke="#333"/><path d="M0,-18 L7,8 L0,2 L-7,8 z" fill="#1a3a5c"/><text y="44" font-size="13" text-anchor="middle" font-weight="bold">N</text></g>`);
  s.push(`<text x="${CX}" y="${H - 8}" font-size="12" text-anchor="middle" fill="#777">Diagrama de flujos direccionales — ${usarHmd ? "hora de máxima demanda" : "total del aforo"} (veh. mixtos)</text>`);
  s.push("</svg>");
  return s.join("\n");
}
