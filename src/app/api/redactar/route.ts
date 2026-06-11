/**
 * POST /api/redactar — la ÚNICA ruta que llama a la API de Anthropic.
 *
 * Diseño de eficiencia:
 *  - Una sola llamada genera las 9 secciones (no una por sección).
 *  - El system prompt (guía + normativa, constante) lleva cache_control:
 *    a partir de la 2.ª llamada se cobra ~10% por esos tokens.
 *  - Salida estructurada vía "tool use": el modelo responde JSON con las
 *    secciones, sin parseo frágil de texto libre.
 *  - El modelo NUNCA calcula: recibe los indicadores ya calculados y se le
 *    instruye citarlos textualmente.
 *  - Se registra `usage` de cada llamada para el tablero de costos.
 *
 * Body: { proyecto: ProyectoEIV, indicadores: Indicadores, modo?: "experto"|"mipyme",
 *         seccion?: string }  // seccion: regenerar solo una
 */
import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const MODELO = "claude-sonnet-4-6";

const SECCIONES = [
  "introduccion", "alcance", "marco_normativo", "descripcion_proyecto",
  "metodologia", "analisis_entorno", "analisis_impacto", "mitigacion", "conclusiones",
] as const;

const SYSTEM = `Eres un ingeniero de tránsito mexicano experto en estudios de impacto vial (EIV) en Tamaulipas. Redactas documentos técnicos para entrega a autoridades municipales.

REGLAS DE ORO:
1. NUNCA calcules ni inventes cifras. Usa exclusivamente los números del JSON de indicadores que recibes, citados textualmente.
2. Redacción específica del sitio: nombres reales de vialidades, giro real del proyecto, cifras medidas. Prohibido el texto genérico de plantilla.
3. Tono técnico-administrativo, tercera persona, pasado para el levantamiento ("se registró", "se observó").
4. Cada sección debe REFERENCIAR los cuadros y figuras ("como se muestra en el Cuadro 2...", "la Figura 1 presenta..."). Cuadros: 1 indicadores generales, 2 volúmenes por acceso/movimiento, 3 composición vehicular, 4 variación temporal. Figuras: 1 plano de localización, 2 diagrama de flujos.
5. Interpreta, no solo reportes: FHP cercano a 1.0 = demanda sostenida; cercano a 0.25 = pico concentrado. Composición con >5% de pesados amerita comentario sobre maniobras.
6. Marco normativo en orden jerárquico: Constitución (art. 4°, derecho a la movilidad), Ley General de Movilidad y Seguridad Vial (DOF 17-05-2022), Ley de Movilidad del Estado de Tamaulipas (Decreto 65-561, P.O. 27-04-2023, últ. ref. 03-06-2025), Ley de Asentamientos Humanos del Estado, Reglamento de Construcciones del Estado, Reglamento de Tránsito municipal, y NOM-034-SCT2-2011 para señalamiento. Una frase de pertinencia POR ESTE proyecto en cada una.
7. El análisis de impacto debe razonar: demanda de cajones vs. oferta, maniobras de entrada/salida sobre la vialidad, conflicto vehículo-peatón, operación en la hora de máxima demanda.
8. Mitigación: medidas concretas y ubicadas (en qué acceso/tramo), citando NOM-034-SCT2-2011 donde aplique.
9. Conclusiones con juicio técnico: ¿impactos mitigables?, ¿proyecto compatible?, ¿bajo qué condiciones?
10. Si modo="mipyme": añade al final de las conclusiones la leyenda de que el documento es preliminar y requiere validación y firma de un responsable técnico para trámites oficiales.`;

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey)
    return NextResponse.json(
      { error: "Falta ANTHROPIC_API_KEY en las variables de entorno de Vercel." },
      { status: 501 },
    );

  const { proyecto, indicadores, modo = "experto", seccion } = await req.json();
  if (!proyecto || !indicadores)
    return NextResponse.json({ error: "Body requiere {proyecto, indicadores}" }, { status: 400 });

  const pedidas = seccion ? [seccion] : [...SECCIONES];
  const tool = {
    name: "entregar_secciones",
    description: "Entrega las secciones redactadas del estudio de impacto vial",
    input_schema: {
      type: "object",
      properties: Object.fromEntries(
        pedidas.map((s) => [s, { type: "string", description: `Texto de la sección ${s} (párrafos separados por \\n\\n)` }]),
      ),
      required: pedidas,
    },
  };

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODELO,
      max_tokens: seccion ? 2000 : 8000,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      tools: [tool],
      tool_choice: { type: "tool", name: "entregar_secciones" },
      messages: [{
        role: "user",
        content:
          `Redacta ${seccion ? `solo la sección "${seccion}"` : "las 9 secciones"} del EIV. Modo: ${modo}.\n\n` +
          `DATOS DEL PROYECTO:\n${JSON.stringify(proyecto.proy ?? proyecto, null, 1)}\n\n` +
          `CONFIGURACIÓN DEL AFORO:\n${JSON.stringify(proyecto.aforo ?? {}, null, 1)}\n\n` +
          `INDICADORES CALCULADOS (cítalos textualmente, no recalcules):\n${JSON.stringify(indicadores, null, 1)}`,
      }],
    }),
  });

  if (!r.ok) {
    const detalle = await r.text();
    return NextResponse.json({ error: `Anthropic API ${r.status}`, detalle }, { status: 502 });
  }
  const data = await r.json();
  const toolUse = (data.content as { type: string; input?: Record<string, string> }[])
    .find((b) => b.type === "tool_use");

  // Telemetría de costos: visible en logs de Vercel. TODO: persistir en BD.
  console.log("[redactar.usage]", JSON.stringify({ modelo: MODELO, modo, seccion: seccion ?? "todas", usage: data.usage }));

  return NextResponse.json({ secciones: toolUse?.input ?? {}, usage: data.usage });
}
