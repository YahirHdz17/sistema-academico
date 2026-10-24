/** Calendario por tipo de periodo. AGO-DIC viene de tu constancia; ENE-JUN y VERANO son supuestos: ajústalos. */
interface Calendario {
  inicio: [number, number];      // [mes, día]
  fin: [number, number];
  vacIni?: [number, number];
  vacFin?: [number, number];
  vacFinSiguienteAnio?: boolean; // las vacaciones terminan al año siguiente
}

const CALENDARIOS: Record<'ENE-JUN' | 'AGO-DIC' | 'VERANO', Calendario> = {
  'AGO-DIC': { inicio: [8, 24], fin: [12, 11], vacIni: [12, 12], vacFin: [1, 24], vacFinSiguienteAnio: true },
  'ENE-JUN': { inicio: [1, 26], fin: [6, 12], vacIni: [6, 13], vacFin: [8, 23] },
  VERANO: { inicio: [6, 22], fin: [7, 31] },
};

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

export const fechaLarga = (d: Date) => `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
export const mesNombre = (d: Date) => MESES[d.getMonth()];

export interface Fechas { inicio: string; fin: string; vacIni?: string; vacFin?: string }

/** Acepta 'AGO-DIC 2026', 'ENE-JUN 2026' y '2026-1' / '2026-2' / '2026-3'. null si no lo reconoce. */
export function periodoFechas(periodo: string): Fechas | null {
  let tipo: keyof typeof CALENDARIOS | null = null;
  let anio = 0;
  let m = /^(ENE-JUN|AGO-DIC)\s+(\d{4})$/i.exec(periodo.trim());
  if (m) {
    tipo = m[1].toUpperCase() as 'ENE-JUN' | 'AGO-DIC';
    anio = Number(m[2]);
  } else if ((m = /^(\d{4})-([1-3])$/.exec(periodo.trim()))) {
    anio = Number(m[1]);
    tipo = m[2] === '1' ? 'ENE-JUN' : m[2] === '2' ? 'AGO-DIC' : 'VERANO';
  }
  if (!tipo) return null;

  const c = CALENDARIOS[tipo];
  const f = ([mes, dia]: [number, number], y = anio) => fechaLarga(new Date(y, mes - 1, dia));
  return {
    inicio: f(c.inicio),
    fin: f(c.fin),
    vacIni: c.vacIni ? f(c.vacIni) : undefined,
    vacFin: c.vacFin ? f(c.vacFin, c.vacFinSiguienteAnio ? anio + 1 : anio) : undefined,
  };
}