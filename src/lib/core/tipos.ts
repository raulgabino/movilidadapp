/** Tipos del formato de datos eiv_v1 (compatible con la app de campo y el skill). */

export type ClaseVehicular = "auto" | "moto" | "camion" | "bus" | "trailer" | "bici";
export type Movimiento = "F" | "I" | "D" | "U";
export type Acceso = "N" | "S" | "E" | "O";

export const CLASES: [ClaseVehicular, string][] = [
  ["auto", "Autos"], ["moto", "Motos"], ["camion", "Camiones"],
  ["bus", "Autobuses"], ["trailer", "Tráileres"], ["bici", "Bicicletas"],
];
export const FEQ: Record<ClaseVehicular, number> = {
  auto: 1.0, moto: 0.33, camion: 2.5, bus: 2.0, trailer: 3.5, bici: 0.33,
};
export const MOVS: [Movimiento, string][] = [
  ["F", "Frente"], ["I", "Vta. izquierda"], ["D", "Vta. derecha"], ["U", "Vta. en U"],
];
export const ACCESOS: [Acceso, string][] = [
  ["N", "Norte"], ["S", "Sur"], ["E", "Este"], ["O", "Oeste"],
];

export type ConteoMovimiento = Partial<Record<ClaseVehicular, number>>;
export interface CeldaAcceso {
  F: ConteoMovimiento; I: ConteoMovimiento; D: ConteoMovimiento; U: ConteoMovimiento;
  peat: number;
}
export type Periodo = Record<Acceso, CeldaAcceso>;

export interface DatosProyecto {
  nombre?: string; giro?: string; dir?: string; mpio?: string;
  sup?: string; supc?: string; cajones?: string; emp?: string; vis?: string;
  horario?: string; resp?: string; fecha?: string; entorno?: string;
  lat?: number; lon?: number;
}

export interface ConfigAforo {
  nombre: string; fecha: string; inicio: string; nper: number;
  vias: Record<Acceso, string>;
}

export interface ProyectoEIV {
  proy: DatosProyecto;
  aforo: ConfigAforo;
  conteos: Periodo[];
}

export interface Indicadores {
  nPeriodos: number;
  horasObservacion: number;
  inicio: string;
  totalMixtos: number;
  vhmd: number;
  horaPico: string;
  iInicioHmd: number;
  q15Max: number;
  fhp: number;
  vhmdEquivalentes: number;
  peatonesTotal: number;
  peatonesPorAcceso: Record<Acceso, number>;
  composicion: Record<ClaseVehicular, number>;
  composicionPct: Record<ClaseVehicular, number>;
  movTotal: Record<Acceso, Record<Movimiento, number>>;
  movHmd: Record<Acceso, Record<Movimiento, number>>;
  porPeriodo: { periodo: number; horario: string; vehMixtos: number; enHmd: boolean }[];
}
