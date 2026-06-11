"use client";
/**
 * Herramienta principal: captura de proyecto y aforos, resultados,
 * planimetría y generación del documento. Estado en localStorage
 * (formato eiv_v1, compatible con la app de campo HTML y el skill).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ACCESOS, CLASES, MOVS, type Acceso, type ClaseVehicular, type Movimiento, type Periodo, type ProyectoEIV } from "@/lib/core/tipos";
import { calcularIndicadores, periodoVacio, horaPeriodo } from "@/lib/core/indicadores";
import { generarDiagramaSVG } from "@/lib/core/diagrama";
import { generarPlanoSVG, type ViaOSM } from "@/lib/core/plano";

const NUEVO = (): ProyectoEIV => ({
  proy: { mpio: "Ciudad Victoria, Tamaulipas" },
  aforo: { nombre: "", fecha: "", inicio: "07:00", nper: 12, vias: { N: "", S: "", E: "", O: "" } },
  conteos: Array.from({ length: 12 }, periodoVacio),
});

function svgAPng(svg: string, ancho = 1400): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = ancho; c.height = Math.round((ancho * img.height) / img.width) || ancho;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(async (b) => {
        URL.revokeObjectURL(url);
        if (!b) return reject(new Error("canvas vacío"));
        resolve(new Uint8Array(await b.arrayBuffer()));
      }, "image/png");
    };
    img.onerror = reject;
    img.src = url;
  });
}

export default function Captura() {
  const [s, setS] = useState<ProyectoEIV>(NUEVO);
  const [tab, setTab] = useState<"proy" | "aforo" | "res" | "doc">("proy");
  const [per, setPer] = useState(0);
  const [acc, setAcc] = useState<Acceso>("N");
  const [movTap, setMovTap] = useState<Movimiento>("F");
  const [vias, setVias] = useState<ViaOSM[] | null>(null);
  const [estado, setEstado] = useState("");
  const [secciones, setSecciones] = useState<Record<string, string> | null>(null);
  const cargado = useRef(false);

  useEffect(() => {
    try {
      const j = localStorage.getItem("eiv_v1");
      if (j) setS(JSON.parse(j));
    } catch { /* estado nuevo */ }
    cargado.current = true;
  }, []);
  useEffect(() => {
    if (cargado.current) try { localStorage.setItem("eiv_v1", JSON.stringify(s)); } catch { /* sin espacio */ }
  }, [s]);

  const ind = useMemo(() => calcularIndicadores(s), [s]);
  const diagramaSVG = useMemo(
    () => generarDiagramaSVG(ind, s.aforo.vias, true), [ind, s.aforo.vias]);
  const planoSVG = useMemo(() => {
    if (!vias || !s.proy.lat || !s.proy.lon) return null;
    return generarPlanoSVG(s.proy.lat, s.proy.lon, 500, vias,
      `Plano de localización — ${s.proy.nombre ?? ""}`, s.proy.nombre || "PREDIO");
  }, [vias, s.proy.lat, s.proy.lon, s.proy.nombre]);

  const upd = (fn: (c: ProyectoEIV) => void) =>
    setS((prev) => { const c = structuredClone(prev); fn(c); return c; });

  const inc = (m: Movimiento | "peat", k: ClaseVehicular | null, delta: number) =>
    upd((c) => {
      const celda = c.conteos[per][acc];
      if (m === "peat") celda.peat = Math.max(0, (celda.peat ?? 0) + delta);
      else if (k) celda[m][k] = Math.max(0, (celda[m][k] ?? 0) + delta);
    });

  const setNper = (n: number) =>
    upd((c) => {
      c.aforo.nper = n;
      while (c.conteos.length < n) c.conteos.push(periodoVacio());
      c.conteos.length = n;
    });

  async function buscarUbicacion() {
    setEstado("Geocodificando…");
    try {
      let lat = s.proy.lat, lon = s.proy.lon;
      if (!lat || !lon) {
        const r = await fetch(`/api/geo?direccion=${encodeURIComponent(`${s.proy.dir}, ${s.proy.mpio}`)}`);
        if (!r.ok) throw new Error((await r.json()).error);
        const g = await r.json(); lat = g.lat; lon = g.lon;
        upd((c) => { c.proy.lat = lat; c.proy.lon = lon; });
      }
      setEstado("Descargando vialidades OSM…");
      const r2 = await fetch(`/api/geo?lat=${lat}&lon=${lon}&radio=500`);
      if (!r2.ok) throw new Error((await r2.json()).error);
      setVias((await r2.json()).vias);
      setEstado("");
    } catch (e) { setEstado(`Error: ${String(e)} — puede capturar lat/lon manualmente.`); }
  }

  async function generarEstudio() {
    setEstado("Redactando con IA (Sonnet 4.6)…");
    try {
      const r = await fetch("/api/redactar", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ proyecto: s, indicadores: ind, modo: "experto" }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      const { secciones: sec, usage } = await r.json();
      setSecciones(sec);
      setEstado(`Redacción lista (tokens: ${usage?.input_tokens ?? "?"} in / ${usage?.output_tokens ?? "?"} out). Generando Word…`);
      const { generarDocx } = await import("@/lib/docx/generarDocx");
      const [plano, diagrama] = await Promise.all([
        planoSVG ? svgAPng(planoSVG) : Promise.resolve(null),
        svgAPng(diagramaSVG),
      ]);
      const blob = await generarDocx(s, ind, sec, { plano, diagrama });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `EIV_${(s.proy.nombre ?? "proyecto").replace(/\W+/g, "_")}.docx`;
      a.click();
      setEstado("Documento descargado.");
    } catch (e) { setEstado(`Error: ${String(e)}`); }
  }

  const exportar = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(s, null, 1)], { type: "application/json" }));
    a.download = `${(s.proy.nombre ?? "eiv").replace(/\W+/g, "_")}.json`;
    a.click();
  };

  const celda = s.conteos[per]?.[acc];
  const F = (campo: keyof ProyectoEIV["proy"], etiqueta: string, tipo = "text") => (
    <label className="fld">{etiqueta}
      <input type={tipo} value={(s.proy[campo] as string) ?? ""}
        onChange={(e) => upd((c) => { (c.proy as Record<string, unknown>)[campo] = e.target.value; })} />
    </label>
  );

  return (
    <main className="wrap">
      <h1>Estudio de Impacto Vial</h1>
      <nav className="tabs">
        {([["proy", "1 · Proyecto"], ["aforo", "2 · Aforo"], ["res", "3 · Resultados"], ["doc", "4 · Documento"]] as const)
          .map(([t, n]) => <button key={t} className={tab === t ? "act" : ""} onClick={() => setTab(t)}>{n}</button>)}
      </nav>

      {tab === "proy" && (
        <section className="card">
          <div className="grid2">
            {F("nombre", "Nombre del proyecto")}{F("giro", "Giro / uso de suelo")}
            {F("dir", "Dirección")}{F("mpio", "Municipio")}
            {F("sup", "Superficie predio (m²)")}{F("supc", "Superficie construida (m²)")}
            {F("cajones", "Cajones")}{F("emp", "Empleados")}
            {F("vis", "Visitantes/día")}{F("horario", "Horario")}
            {F("resp", "Responsable técnico")}{F("fecha", "Fecha", "date")}
          </div>
          <div className="grid2">
            <label className="fld">Lat (opcional)<input type="number" step="any" value={s.proy.lat ?? ""}
              onChange={(e) => upd((c) => { c.proy.lat = parseFloat(e.target.value) || undefined; })} /></label>
            <label className="fld">Lon (opcional)<input type="number" step="any" value={s.proy.lon ?? ""}
              onChange={(e) => upd((c) => { c.proy.lon = parseFloat(e.target.value) || undefined; })} /></label>
          </div>
          <button className="btn" onClick={buscarUbicacion}>📍 Ubicar y descargar plano OSM</button>
          <span className="estado">{estado}</span>
        </section>
      )}

      {tab === "aforo" && celda && (
        <section className="card">
          <div className="grid2">
            <label className="fld">Intersección<input value={s.aforo.nombre}
              onChange={(e) => upd((c) => { c.aforo.nombre = e.target.value; })} /></label>
            <label className="fld">Fecha del aforo<input type="date" value={s.aforo.fecha}
              onChange={(e) => upd((c) => { c.aforo.fecha = e.target.value; })} /></label>
            <label className="fld">Hora de inicio<input type="time" value={s.aforo.inicio}
              onChange={(e) => upd((c) => { c.aforo.inicio = e.target.value; })} /></label>
            <label className="fld">Periodos de 15 min<input type="number" min={4} max={64} value={s.aforo.nper}
              onChange={(e) => setNper(Math.max(4, parseInt(e.target.value) || 12))} /></label>
            {ACCESOS.map(([a, n]) => (
              <label key={a} className="fld">Vialidad {n}<input value={s.aforo.vias[a as Acceso]}
                onChange={(e) => upd((c) => { c.aforo.vias[a as Acceso] = e.target.value; })} /></label>
            ))}
          </div>

          <div className="pernav">
            <button onClick={() => setPer(Math.max(0, per - 1))}>◀</button>
            <b>Periodo {per + 1}/{s.conteos.length} · {horaPeriodo(s.aforo.inicio, per).join(" – ")}</b>
            <button onClick={() => setPer(Math.min(s.conteos.length - 1, per + 1))}>▶</button>
          </div>
          <div className="tabs">
            {ACCESOS.map(([a, n]) => (
              <button key={a} className={acc === a ? "act" : ""} onClick={() => setAcc(a as Acceso)}>
                {n}{s.aforo.vias[a as Acceso] ? ` (${s.aforo.vias[a as Acceso]})` : ""}</button>
            ))}
          </div>
          <table><thead><tr><th>Movimiento</th>{CLASES.map(([k, n]) => <th key={k}>{n}</th>)}</tr></thead>
            <tbody>
              {MOVS.map(([m, mn]) => (
                <tr key={m}><td className="l"><b>{mn}</b></td>
                  {CLASES.map(([k]) => (
                    <td key={k}><div className="cnt">
                      <button onClick={() => inc(m as Movimiento, k as ClaseVehicular, -1)}>−</button>
                      <span>{celda[m as Movimiento][k as ClaseVehicular] ?? 0}</span>
                      <button className="mas" onClick={() => inc(m as Movimiento, k as ClaseVehicular, 1)}>+</button>
                    </div></td>
                  ))}</tr>
              ))}
              <tr><td className="l"><b>Peatones</b></td><td colSpan={CLASES.length}><div className="cnt">
                <button onClick={() => inc("peat", null, -1)}>−</button><span>{celda.peat}</span>
                <button className="mas" onClick={() => inc("peat", null, 1)}>+</button></div></td></tr>
            </tbody></table>

          <h3>Modo campo (toque rápido)</h3>
          <select value={movTap} onChange={(e) => setMovTap(e.target.value as Movimiento)}>
            {MOVS.map(([m, n]) => <option key={m} value={m}>{n}</option>)}
          </select>
          <div className="tapzone">
            {CLASES.map(([k, n]) => (
              <button key={k} className="tap" onClick={() => inc(movTap, k as ClaseVehicular, 1)}>
                <b>{celda[movTap][k as ClaseVehicular] ?? 0}</b>{n}</button>
            ))}
            <button className="tap" onClick={() => inc("peat", null, 1)}><b>{celda.peat}</b>🚶 Peatón</button>
          </div>
        </section>
      )}

      {tab === "res" && (
        <section className="card">
          <div className="kpis">
            {[["Veh. totales", ind.totalMixtos], ["VHMD", ind.vhmd], ["Hora pico", ind.horaPico],
            ["FHP", ind.fhp], ["Veh. eq. HMD", ind.vhmdEquivalentes], ["Peatones", ind.peatonesTotal]]
              .map(([t, v]) => <div key={String(t)} className="kpi"><b>{String(v)}</b><span>{String(t)}</span></div>)}
          </div>
          <h3>Diagrama de flujos (HMD)</h3>
          <div className="svgbox" dangerouslySetInnerHTML={{ __html: diagramaSVG }} />
          {planoSVG && (<><h3>Plano de localización</h3>
            <div className="svgbox" dangerouslySetInnerHTML={{ __html: planoSVG }} /></>)}
          {!planoSVG && <p className="muted">Para el plano: captura dirección o lat/lon en Proyecto y pulsa “Ubicar”.</p>}
        </section>
      )}

      {tab === "doc" && (
        <section className="card">
          <p>Genera la redacción técnica con IA (una sola llamada a Sonnet 4.6 con tus
            indicadores ya calculados) y descarga el Word con cuadros y figuras.</p>
          <div className="row">
            <button className="btn" onClick={generarEstudio}>📄 Generar estudio (.docx)</button>
            <button className="btn sec" onClick={exportar}>💾 Exportar JSON</button>
          </div>
          <span className="estado">{estado}</span>
          {secciones && Object.entries(secciones).map(([k, v]) => (
            <details key={k}><summary><b>{k}</b></summary><p className="pre">{v}</p></details>
          ))}
        </section>
      )}
    </main>
  );
}
