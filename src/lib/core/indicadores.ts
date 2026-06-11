/**
 * Cálculo de indicadores del aforo. Port 1:1 de scripts/indicadores.py del
 * skill — los tests en tests/indicadores.test.ts verifican que produce los
 * mismos números que la versión Python validada (VHMD 1037, FHP 0.834...).
 * Determinista: nada de esto toca la API de IA.
 */
import {
  ACCESOS, CLASES, FEQ, MOVS,
  type Acceso, type CeldaAcceso, type ClaseVehicular, type Indicadores,
  type Movimiento, type Periodo, type ProyectoEIV,
} from "./tipos";

export function horaPeriodo(inicio: string, i: number): [string, string] {
  const [h, m] = (inicio || "07:00").split(":").map(Number);
  const t0 = h * 60 + m + i * 15;
  const f = (t: number) =>
    `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  return [f(t0), f(t0 + 15)];
}

function volCelda(c: CeldaAcceso, clase?: ClaseVehicular): number {
  let t = 0;
  for (const [m] of MOVS) {
    const mv = c[m as Movimiento] ?? {};
    if (clase) t += mv[clase] ?? 0;
    else for (const [k] of CLASES) t += mv[k] ?? 0;
  }
  return t;
}

export function calcularIndicadores(d: Pick<ProyectoEIV, "aforo" | "conteos">): Indicadores {
  const conteos = d.conteos;
  const inicio = d.aforo?.inicio ?? "07:00";
  const n = conteos.length;

  const porPer = conteos.map((p) =>
    ACCESOS.reduce((s, [a]) => s + volCelda(p[a as Acceso]), 0),
  );
  const total = porPer.reduce((a, b) => a + b, 0);

  const peatAcc = {} as Record<Acceso, number>;
  for (const [a] of ACCESOS)
    peatAcc[a as Acceso] = conteos.reduce((s, p) => s + (p[a as Acceso].peat ?? 0), 0);
  const peatTot = Object.values(peatAcc).reduce((a, b) => a + b, 0);

  const comp = {} as Record<ClaseVehicular, number>;
  for (const [k] of CLASES) comp[k as ClaseVehicular] = 0;
  for (const p of conteos)
    for (const [a] of ACCESOS)
      for (const [k] of CLASES)
        comp[k as ClaseVehicular] += volCelda(p[a as Acceso], k as ClaseVehicular);

  // Hora de máxima demanda: ventana móvil de 4 periodos de 15 min
  let vhmd = 0, iIni = 0;
  if (n >= 4)
    for (let i = 0; i <= n - 4; i++) {
      const s = porPer[i] + porPer[i + 1] + porPer[i + 2] + porPer[i + 3];
      if (s > vhmd) { vhmd = s; iIni = i; }
    }
  const q15 = n >= 4 ? Math.max(...porPer.slice(iIni, iIni + 4)) : 0;
  const fhp = q15 > 0 ? vhmd / (4 * q15) : 0;

  let vhmdEq = 0;
  if (n >= 4)
    for (const p of conteos.slice(iIni, iIni + 4))
      for (const [a] of ACCESOS)
        for (const [k] of CLASES)
          vhmdEq += volCelda(p[a as Acceso], k as ClaseVehicular) * FEQ[k as ClaseVehicular];

  const movTotal = {} as Record<Acceso, Record<Movimiento, number>>;
  const movHmd = {} as Record<Acceso, Record<Movimiento, number>>;
  for (const [a] of ACCESOS) {
    movTotal[a as Acceso] = { F: 0, I: 0, D: 0, U: 0 };
    movHmd[a as Acceso] = { F: 0, I: 0, D: 0, U: 0 };
    for (const [m] of MOVS) {
      const sumMov = (ps: Periodo[]) =>
        ps.reduce((s, p) => {
          const mv = p[a as Acceso][m as Movimiento] ?? {};
          return s + CLASES.reduce((x, [k]) => x + (mv[k as ClaseVehicular] ?? 0), 0);
        }, 0);
      movTotal[a as Acceso][m as Movimiento] = sumMov(conteos);
      movHmd[a as Acceso][m as Movimiento] = n >= 4 ? sumMov(conteos.slice(iIni, iIni + 4)) : 0;
    }
  }

  const [hp0] = horaPeriodo(inicio, iIni);
  const [, hp1] = horaPeriodo(inicio, iIni + 3);
  const compPct = {} as Record<ClaseVehicular, number>;
  for (const [k] of CLASES)
    compPct[k as ClaseVehicular] = total
      ? Math.round((1000 * comp[k as ClaseVehicular]) / total) / 10 : 0;

  return {
    nPeriodos: n,
    horasObservacion: Math.round((n / 4) * 100) / 100,
    inicio,
    totalMixtos: total,
    vhmd,
    horaPico: n >= 4 ? `${hp0} – ${hp1}` : "—",
    iInicioHmd: iIni,
    q15Max: q15,
    fhp: Math.round(fhp * 1000) / 1000,
    vhmdEquivalentes: Math.round(vhmdEq),
    peatonesTotal: peatTot,
    peatonesPorAcceso: peatAcc,
    composicion: comp,
    composicionPct: compPct,
    movTotal,
    movHmd,
    porPeriodo: porPer.map((x, i) => {
      const [a, b] = horaPeriodo(inicio, i);
      return { periodo: i + 1, horario: `${a} – ${b}`, vehMixtos: x, enHmd: n >= 4 && i >= iIni && i < iIni + 4 };
    }),
  };
}

/** Celda y periodo vacíos, para la app de captura. */
export function celdaVacia(): CeldaAcceso {
  const mk = () => Object.fromEntries(CLASES.map(([k]) => [k, 0]));
  return { F: mk(), I: mk(), D: mk(), U: mk(), peat: 0 } as CeldaAcceso;
}
export function periodoVacio(): Periodo {
  return Object.fromEntries(ACCESOS.map(([a]) => [a, celdaVacia()])) as Periodo;
}
