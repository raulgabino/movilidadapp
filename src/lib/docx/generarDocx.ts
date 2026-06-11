/**
 * Genera el .docx del estudio en el NAVEGADOR (sin función de servidor):
 * recibe las secciones redactadas por la IA, los indicadores calculados y
 * las figuras como PNG (convertidas de SVG con canvas), y arma el documento
 * con portada, cuadros y figuras numeradas.
 */
import {
  AlignmentType, Document, HeadingLevel, ImageRun, Packer, PageBreak,
  Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
} from "docx";
import { ACCESOS, CLASES, FEQ, MOVS, type Acceso, type ClaseVehicular, type Indicadores, type Movimiento, type ProyectoEIV } from "../core/tipos";

const TITULOS: Record<string, string> = {
  introduccion: "1. Introducción", alcance: "2. Alcance del estudio",
  marco_normativo: "3. Marco normativo", descripcion_proyecto: "4. Descripción del proyecto",
  metodologia: "5. Metodología", analisis_entorno: "6. Análisis del entorno",
  analisis_impacto: "7. Análisis de impacto", mitigacion: "8. Propuestas de mitigación",
  conclusiones: "9. Conclusiones",
};

function parrafos(texto: string): Paragraph[] {
  return (texto || "").split(/\n\n+/).filter(Boolean).map(
    (t) => new Paragraph({ children: [new TextRun(t.replace(/\n/g, " "))], spacing: { after: 160 }, alignment: AlignmentType.JUSTIFIED }),
  );
}

function fila(celdas: string[], header = false): TableRow {
  return new TableRow({
    children: celdas.map((c) => new TableCell({
      shading: header ? { fill: "1A3A5C" } : undefined,
      children: [new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: c, bold: header, color: header ? "FFFFFF" : undefined, size: 18 })],
      })],
    })),
  });
}

function cuadro(titulo: string, filas: TableRow[]): (Paragraph | Table)[] {
  return [
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: filas }),
    new Paragraph({
      children: [new TextRun({ text: titulo, italics: true, size: 16, color: "555555" })],
      spacing: { before: 80, after: 240 },
    }),
  ];
}

function figura(png: Uint8Array | null, pie: string, ancho = 580): (Paragraph)[] {
  if (!png) return [];
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new ImageRun({ type: "png", data: png, transformation: { width: ancho, height: ancho } })],
      spacing: { before: 120 },
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: pie, italics: true, size: 16, color: "555555" })],
      spacing: { after: 240 },
    }),
  ];
}

export async function generarDocx(
  d: ProyectoEIV, ind: Indicadores, secciones: Record<string, string>,
  figuras: { plano: Uint8Array | null; diagrama: Uint8Array | null },
): Promise<Blob> {
  const p = d.proy;
  const hijos: (Paragraph | Table)[] = [
    // Portada
    new Paragraph({ text: "", spacing: { before: 3200 } }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "ESTUDIO DE IMPACTO VIAL", bold: true, size: 56, color: "1A3A5C" })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400 }, children: [new TextRun({ text: p.nombre ?? "", bold: true, size: 30 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${p.dir ?? ""} — ${p.mpio ?? ""}`, size: 24 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1200 }, children: [new TextRun({ text: `Responsable: ${p.resp ?? ""}`, size: 22 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Fecha: ${p.fecha ?? ""}`, size: 22 })] }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  for (const clave of Object.keys(TITULOS)) {
    hijos.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 280, after: 160 }, children: [new TextRun({ text: TITULOS[clave], bold: true, color: "1A3A5C" })] }));
    hijos.push(...parrafos(secciones[clave] ?? ""));

    if (clave === "descripcion_proyecto" && figuras.plano)
      hijos.push(...figura(figuras.plano, "Figura 1. Plano de localización y área de influencia (OpenStreetMap)."));

    if (clave === "analisis_entorno") {
      hijos.push(...cuadro("Cuadro 1. Indicadores generales del aforo.", [
        fila(["Indicador", "Valor"], true),
        fila(["Vehículos mixtos totales aforados", String(ind.totalMixtos)]),
        fila(["Volumen horario de máxima demanda (VHMD)", String(ind.vhmd)]),
        fila(["Hora de máxima demanda", ind.horaPico]),
        fila(["Factor de hora pico (FHP)", String(ind.fhp)]),
        fila(["Vehículos equivalentes en la HMD", String(ind.vhmdEquivalentes)]),
        fila(["Cruces peatonales totales", String(ind.peatonesTotal)]),
      ]));
      hijos.push(...cuadro("Cuadro 2. Volúmenes por acceso y movimiento (total del aforo, veh. mixtos).", [
        fila(["Acceso", ...MOVS.map(([, n]) => n), "Total", "Peatones"], true),
        ...ACCESOS.map(([a, an]) => {
          const t = MOVS.reduce((s, [m]) => s + ind.movTotal[a as Acceso][m as Movimiento], 0);
          const via = d.aforo.vias[a as Acceso] ? ` — ${d.aforo.vias[a as Acceso]}` : "";
          return fila([an + via, ...MOVS.map(([m]) => String(ind.movTotal[a as Acceso][m as Movimiento])), String(t), String(ind.peatonesPorAcceso[a as Acceso])]);
        }),
      ]));
      hijos.push(...cuadro("Cuadro 3. Composición vehicular y vehículos equivalentes.", [
        fila(["Clase", "Vehículos", "%", "Factor eq.", "Veh. equivalentes"], true),
        ...CLASES.map(([k, n]) => fila([
          n, String(ind.composicion[k as ClaseVehicular]), `${ind.composicionPct[k as ClaseVehicular]}%`,
          String(FEQ[k as ClaseVehicular]), String(Math.round(ind.composicion[k as ClaseVehicular] * FEQ[k as ClaseVehicular])),
        ])),
      ]));
      hijos.push(...cuadro("Cuadro 4. Variación temporal del flujo (★ = hora de máxima demanda).", [
        fila(["Periodo", "Horario", "Veh. mixtos", "HMD"], true),
        ...ind.porPeriodo.map((x) => fila([String(x.periodo), x.horario, String(x.vehMixtos), x.enHmd ? "★" : ""])),
      ]));
      if (figuras.diagrama)
        hijos.push(...figura(figuras.diagrama, "Figura 2. Diagrama de flujos direccionales — hora de máxima demanda."));
    }
  }

  const doc = new Document({
    styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
    sections: [{ children: hijos }],
  });
  return Packer.toBlob(doc);
}
