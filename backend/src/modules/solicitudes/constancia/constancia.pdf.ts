import { existsSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { CONSTANCIA as C } from './constancia.config';
import { fechaLarga, mesNombre, periodoFechas } from './periodos';

export interface DatosConstancia {
  nombreCompleto: string; // ya en el orden "APELLIDOS NOMBRE"
  matricula: string;
  semestre: number;
  carrera: string;
  periodo: string;
  folio: string;
  fecha: Date;
  urlVerificacion: string;
}

type Parte = [texto: string, negrita?: boolean];

export async function generarConstanciaPdf(d: DatosConstancia): Promise<Buffer> {
  const qr = await QRCode.toBuffer(d.urlVerificacion, { margin: 1, width: 240 });

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: 36, bottom: 30, left: 60, right: 60 },
      info: { Title: `Constancia ${d.matricula}`, Author: C.institucion },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const L = 60;
    const W = 492;
    const gris = '#555555';
    const assets = join(process.cwd(), 'assets', 'constancia');

    const parrafo = (partes: Parte[], y?: number) => {
      partes.forEach(([t, b], i) => {
        const opts = { width: W, align: 'justify' as const, lineGap: 4, continued: i < partes.length - 1 };
        doc.font(b ? 'Helvetica-Bold' : 'Helvetica').fontSize(11);
        if (i === 0) doc.text(t, L, y ?? doc.y, opts);
        else doc.text(t, opts);
      });
    };

    // ---- Encabezado ----
    const enc = join(assets, 'encabezado.png');
    if (existsSync(enc)) {
      doc.image(enc, L, 36, { width: 320 });
    } else {
      doc.font('Helvetica-Bold').fontSize(26).fillColor(gris).text('Educación', L, 40);
      doc.font('Helvetica').fontSize(8)
        .text('Secretaría de Educación Pública  |  Tecnológico Nacional de México', L, 72);
    }
    doc.fillColor('#000000').font('Helvetica-Bold').fontSize(10)
      .text(C.institucion, L, 130, { width: W, align: 'right' });
    doc.font('Helvetica').fontSize(9).fillColor(gris)
      .text('Servicios Escolares', L, 143, { width: W, align: 'right' });

    doc.fillColor('#000000').font('Helvetica').fontSize(11)
      .text(`C.T.: ${C.claveCentro}`, L, 178, { width: W, align: 'right' });
    doc.font('Helvetica').text('Asunto: ', L, 193, { width: W, align: 'right', continued: true })
      .font('Helvetica-Bold').text('CONSTANCIA', { align: 'right' });

    doc.font('Helvetica').fontSize(11).text('A QUIEN CORRESPONDA', L, 245);

    // ---- Cuerpo ----
    const f = periodoFechas(d.periodo);
    const textoPeriodo: Parte[] = f
      ? [
          [', en el periodo comprendido de '],
          [`${f.inicio} al ${f.fin}`, true],
          ...(f.vacIni && f.vacFin
            ? ([[' y con un periodo vacacional de '], [`${f.vacIni} al ${f.vacFin}`, true]] as Parte[])
            : []),
          ['.'],
        ]
      : [[', en el periodo '], [d.periodo, true], ['.']];

    parrafo(
      [
        ['La que suscribe, Jefa del Departamento de Servicios Escolares de este INSTITUTO, hace constar que el(la) alumno(a): '],
        [d.nombreCompleto, true],
        [', con número de control '],
        [d.matricula, true],
        [`, está inscrito(a) en el ${d.semestre}º semestre de la carrera de `],
        [d.carrera.toUpperCase(), true],
        ...textoPeriodo,
      ],
      290,
    );

    doc.moveDown(2);
    const f2 = d.fecha;
    parrafo([
      ['Se extiende la presente '],
      ['CONSTANCIA', true],
      [
        `, a petición de la persona interesada para los fines legales que juzgue pertinentes, en la ciudad de ${C.ciudad}, a los ${f2.getDate()} días del mes de ${mesNombre(f2)} del ${f2.getFullYear()}.`,
      ],
    ]);

    // ---- Firma ----
    doc.moveDown(2.2);
    doc.font('Helvetica').fontSize(11).text('A T E N T A M E N T E', L, doc.y, { width: W, align: 'left' });
    doc.font('Helvetica-Bold').text(C.lema);
    doc.moveDown(2.5);
    doc.font('Helvetica').text(C.jefaNombre);
    doc.text(C.jefaCargo);

    // ---- Verificación ----
    const yV = 600;
    doc.image(qr, 440, yV, { width: 105 });
    doc.font('Helvetica').fontSize(9).fillColor('#000000');
    doc.font('Helvetica-Bold').text('Página para verificar: ', L, yV + 8, { width: 360, continued: true })
      .font('Helvetica').text(d.urlVerificacion);
    doc.font('Helvetica-Bold').text('Página de Constancia: ', L, doc.y + 4, { width: 360, continued: true })
      .font('Helvetica').text(C.nombrePagina);
    doc.font('Helvetica-Bold').text('Folio de verificación: ', L, doc.y + 4, { width: 360, continued: true })
      .font('Helvetica').text(d.folio);

    // ---- Pie ----
    doc.page.margins.bottom = 0;
    const pie = join(assets, 'pie.png');
    if (existsSync(pie)) {
      doc.image(pie, L, 705, { width: W });
    } else {
      doc.moveTo(L, 722).lineTo(L + W, 722).strokeColor('#999999').stroke();
      doc.fillColor(gris).font('Helvetica').fontSize(8)
        .text(C.direccion, L, 728, { width: W, align: 'right' })
        .text(C.contacto, L, 740, { width: W, align: 'right' });
    }
    doc.end();
  });
}

export { fechaLarga };