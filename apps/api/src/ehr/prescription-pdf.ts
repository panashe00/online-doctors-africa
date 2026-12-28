import PDFDocument from 'pdfkit';

export function prescriptionPdf(data: {
  id: string;
  createdAt: string;
  patientId: string;
  prescriberId: string;
  items: { name: string; dosage: string; frequency: string; duration: string }[];
  instructions: string;
}) {
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({
      margin: 50,
      compress: false,
      info: { Title: 'Prescription' },
    });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);
    document.fontSize(18).text('Prescription');
    document.moveDown().fontSize(10).text(data.id).text(data.createdAt);
    document.text('Patient: ' + data.patientId).text('Prescriber: ' + data.prescriberId);
    for (const item of data.items) {
      document.moveDown().fontSize(12).text(item.name);
      document.fontSize(10).text([item.dosage, item.frequency, item.duration].join(' · '));
    }
    if (data.instructions) document.moveDown().text(data.instructions);
    document.end();
  });
}
