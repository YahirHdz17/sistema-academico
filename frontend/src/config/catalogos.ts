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
  { value: 'CONSTANCIA', label: 'Constancia' },
  { value: 'REVISION_CALIFICACION', label: 'Revisión de calificación' },
  { value: 'BAJA_TEMPORAL', label: 'Baja temporal' },
  { value: 'CAMBIO_GRUPO', label: 'Cambio de grupo' },
  { value: 'OTRA', label: 'Otra' },
];

export function etiqueta(lista: { value: string; label: string }[], valor: string): string {
  return lista.find((i) => i.value === valor)?.label ?? valor;
}