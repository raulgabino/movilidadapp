/**
 * Verifica que el port a TypeScript produce EXACTAMENTE los mismos números
 * que la versión Python validada del skill (fixture datos_prueba.json:
 * aforo simulado de la intersección Cristóbal Colón y Matamoros).
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { calcularIndicadores } from "../src/lib/core/indicadores";
import { generarDiagramaSVG } from "../src/lib/core/diagrama";
import type { ProyectoEIV } from "../src/lib/core/tipos";

const d = JSON.parse(
  readFileSync(join(__dirname, "fixtures", "datos_prueba.json"), "utf-8"),
) as ProyectoEIV;
const ind = calcularIndicadores(d);

describe("indicadores (paridad con versión Python validada)", () => {
  it("total de vehículos mixtos", () => expect(ind.totalMixtos).toBe(2217));
  it("VHMD", () => expect(ind.vhmd).toBe(1037));
  it("hora pico", () => expect(ind.horaPico).toBe("08:45 – 09:45"));
  it("Q15 máximo", () => expect(ind.q15Max).toBe(311));
  it("FHP", () => expect(ind.fhp).toBe(0.834));
  it("vehículos equivalentes en HMD", () => expect(ind.vhmdEquivalentes).toBe(1035));
  it("peatones totales", () => expect(ind.peatonesTotal).toBe(221));
  it("ventana HMD inicia en periodo 8 (índice 7)", () => expect(ind.iInicioHmd).toBe(7));
});

describe("diagrama de flujos", () => {
  const svg = generarDiagramaSVG(ind, d.aforo.vias, true);
  it("es un SVG", () => expect(svg.startsWith("<svg")).toBe(true));
  it("las etiquetas de movimientos suman el VHMD", () => {
    const nums = Array.from(svg.matchAll(/fill="#222">(\d+)</g), (m) => parseInt(m[1]));
    expect(nums.reduce((a, b) => a + b, 0)).toBe(1037);
  });
  it("incluye los 4 accesos", () => {
    for (const t of ["ACCESO NORTE", "ACCESO SUR", "ACCESO ESTE", "ACCESO OESTE"])
      expect(svg).toContain(t);
  });
});
