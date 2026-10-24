/** Calificación mínima para considerar una materia aprobada (ajústala a tu institución) */
export const NOTA_APROBATORIA = 70;

export const TIPOS_DOCUMENTO: { value: string; label: string }[] = [
  { value: 'ACTA_NACIMIENTO', label: 'Acta de nacimiento' },
  { value: 'CURP', label: 'CURP' },
  { value: 'COMPROBANTE_DOMICILIO', label: 'Comprobante de domicilio' },
  { value: 'CERTIFICADO_BACHILLERATO', label: 'Certificado de bachillerato' },
  { value: 'IDENTIFICACION', label: 'Identificación oficial' },
  { value: 'OTRO', label: 'Otro' },
];

export const TIPOS_SOLICITUD: { value: string; label: string }[] = [
  { value: 'CONSTANCIA', label: 'Constancia de estudios' },
  { value: 'REVISION_CALIFICACION', label: 'Revisión de calificación' },
  { value: 'BAJA_TEMPORAL', label: 'Baja temporal' },
  { value: 'BAJA_MATERIA', label: 'Baja de materia' },
  { value: 'OTRA', label: 'Otra' },
];

export function etiqueta(lista: { value: string; label: string }[], valor: string): string {
  return lista.find((i) => i.value === valor)?.label ?? valor;
}

/** Materias por carrera. La clave debe ser IDÉNTICA al nombre en la tabla carreras. */
export const MATERIAS_POR_CARRERA: Record<string, string[]> = {
  '(TIC´s) Ingeniería en Tecnologías de la Información y Comunicaciones': [
    'Cálculo Diferencial',
    'Cálculo Integral',
    'Cálculo Vectorial',
    'Álgebra Lineal',
    'Matemáticas Discretas',
    'Probabilidad y Estadística',
    'Física General',
    'Fundamentos de Programación',
    'Programación Orientada a Objetos',
    'Estructura de Datos',
    'Fundamentos de Base de Datos',
    'Taller de Base de Datos',
    'Administración de Bases de Datos',
    'Sistemas Operativos',
    'Fundamentos de Redes',
    'Redes de Computadoras',
    'Programación Web',
    'Ingeniería de Software',
    'Investigación de Operaciones',
    'Taller de Ética',
    'Fundamentos de Investigación',
    'Desarrollo Sustentable',
  ],
  'Ingeniería en Sistemas Computacionales': [
    'Cálculo Diferencial',
    'Cálculo Integral',
    'Álgebra Lineal',
    'Matemáticas Discretas',
    'Probabilidad y Estadística',
    'Fundamentos de Programación',
    'Programación Orientada a Objetos',
    'Estructura de Datos',
    'Fundamentos de Bases de Datos',
    'Taller de Bases de Datos',
    'Sistemas Operativos',
    'Redes de Computadoras',
    'Ingeniería de Software',
    'Lenguajes y Autómatas',
    'Inteligencia Artificial',
    'Taller de Ética',
    'Fundamentos de Investigación',
  ],
  'Ingeniería Electromecánica': [
    'Cálculo Diferencial', 'Cálculo Integral', 'Álgebra Lineal', 'Física General',
    'Química', 'Taller de Ética', 'Fundamentos de Investigación',
  ],
  'Ingeniería Electrónica': [
    'Cálculo Diferencial', 'Cálculo Integral', 'Álgebra Lineal', 'Física General',
    'Química', 'Taller de Ética', 'Fundamentos de Investigación',
  ],
  'Ingeniería en Gestión Empresarial': [
    'Cálculo Diferencial', 'Contabilidad Orientada a los Negocios', 'Fundamentos de Gestión Empresarial',
    'Taller de Ética', 'Fundamentos de Investigación', 'Desarrollo Sustentable',
  ],
  'Ingeniería Industrial': [
    'Cálculo Diferencial', 'Cálculo Integral', 'Álgebra Lineal', 'Física General',
    'Química', 'Taller de Ética', 'Fundamentos de Investigación',
  ],
  'Ingeniería Química': [
    'Cálculo Diferencial', 'Cálculo Integral', 'Álgebra Lineal', 'Física General',
    'Química', 'Taller de Ética', 'Fundamentos de Investigación',
  ],
  'Ingeniería Mecatrónica': [
    'Cálculo Diferencial', 'Cálculo Integral', 'Álgebra Lineal', 'Física General',
    'Química', 'Taller de Ética', 'Fundamentos de Investigación',
  ],
  'Ingeniería en Logística': [
    'Cálculo Diferencial', 'Química', 'Taller de Ética', 'Fundamentos de Investigación',
    'Desarrollo Sustentable',
  ],
};