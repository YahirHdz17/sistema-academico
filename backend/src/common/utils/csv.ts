export interface FilaCsv {
  /** Número de fila tal como la ve el usuario en Excel (el encabezado es la fila 1) */
  fila: number;
  celdas: string[];
}

export interface CsvParseado {
  encabezados: string[];
  filas: FilaCsv[];
}

/** Quita acentos y mayúsculas: "Número de Control" -> "numero de control" */
export const normalizarTexto = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/**
 * Lector de CSV sin dependencias. Acepta "," o ";" (Excel en español usa ";"),
 * comillas dobles con "" como escape, BOM y saltos de línea \r\n.
 * Ignora filas totalmente vacías.
 */
export function parseCsv(texto: string): CsvParseado {
  const limpio = texto.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const primera = limpio.split('\n').find((l) => l.trim() !== '') ?? '';
  const delim = (primera.match(/;/g) ?? []).length > (primera.match(/,/g) ?? []).length ? ';' : ',';

  const registros: string[][] = [];
  let celda = '';
  let fila: string[] = [];
  let entreComillas = false;

  const cerrarCelda = () => {
    fila.push(celda.trim());
    celda = '';
  };
  const cerrarFila = () => {
    cerrarCelda();
    registros.push(fila);
    fila = [];
  };

  for (let i = 0; i < limpio.length; i++) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        celda += c;
      }
    } else if (c === '"' && celda === '') {
      entreComillas = true;
    } else if (c === delim) {
      cerrarCelda();
    } else if (c === '\n') {
      cerrarFila();
    } else {
      celda += c;
    }
  }
  if (celda !== '' || fila.length) cerrarFila();

  // Se conserva el número de fila original aunque se omitan filas vacías
  const conNumero = registros.map((celdas, i) => ({ fila: i + 1, celdas }));
  const noVacias = conNumero.filter((r) => r.celdas.some((c) => c !== ''));
  const [cabecera, ...resto] = noVacias;
  return {
    encabezados: (cabecera?.celdas ?? []).map(normalizarTexto),
    filas: resto,
  };
}