// Il libro di ricette come file PDF, fatto nel browser: copertina con il marchio, una pagina di
// consigli, poi una ricetta per pagina. Usa i caratteri interni del PDF (Times e Helvetica), così
// il file resta leggero. jsPDF si carica solo quando qualcuno scarica un libro.
import { BRAND } from '../lib/brand';
import { COOK_NOTE, GENERAL, TIERS, bookSubtitle, bookTitle, recipeMeta, type BookInfo, type Recipe } from '../lib/books';
import { PALETTE, markSvg } from '../lib/mark';

const C = Object.fromEntries(PALETTE.map((c) => [c.id, c.hex])) as Record<string, string>;
const W = 210, H = 297, M = 22, TEXT = W - 2 * M, BOTTOM = H - 24;

/** The built-in PDF fonts know Western European letters only: anything else becomes its plain form. */
export const pdfText = (s: string) => s
  .replace(/[‘’ʼ]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...')
  .replace(/[‐‑]/g, '-').replace(/ /g, ' ').replace(/[^\x20-\x7e¡-ÿ–—€\n]/g, '');

async function markPng(): Promise<string | null> {
  try {
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markSvg('colore', 'pdf-mark'))}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    c.getContext('2d')!.drawImage(img, 0, 0, 480, 480);
    return c.toDataURL('image/png');
  } catch { return null; }
}

export async function bookPdf(info: BookInfo, recipes: Recipe[]): Promise<Blob> {
  const { jsPDF: PDF } = await import('jspdf');
  const doc = new PDF({ unit: 'mm', format: 'a4' });
  const mark = await markPng();
  const title = pdfText(bookTitle(info));
  doc.setProperties({ title: `${title} - ricette`, author: BRAND.name, subject: 'Ricette vegane con funghi coltivati' });
  let y = 0;

  const font = (family: 'times' | 'helvetica', style: 'normal' | 'bold' | 'italic', size: number, color = C.inchiostro) => {
    doc.setFont(family, style); doc.setFontSize(size); doc.setTextColor(color);
  };
  const lineH = (size: number, k = 1.42) => size * 0.3528 * k;
  /** Writes a wrapped paragraph at y and moves y below it; starts a new page when it would not fit. */
  const para = (text: string, size: number, opts: { x?: number; width?: number; k?: number; gap?: number } = {}) => {
    const x = opts.x ?? M, lh = lineH(size, opts.k);
    for (const line of doc.splitTextToSize(pdfText(text), opts.width ?? TEXT) as string[]) {
      if (y + lh > BOTTOM) { doc.addPage(); y = M + 6; }
      doc.text(line, x, y + lh * 0.75);
      y += lh;
    }
    y += opts.gap ?? 0;
  };
  const heightOf = (text: string, size: number, width = TEXT, k?: number) => (doc.splitTextToSize(pdfText(text), width) as string[]).length * lineH(size, k);

  // --- copertina ---
  doc.setFillColor(C.carta); doc.rect(0, 0, W, H, 'F');
  doc.setFillColor(C.oliva); doc.rect(0, H - 46, W, 46, 'F');
  if (mark) doc.addImage(mark, 'PNG', W / 2 - 24, 48, 48, 48);
  font('helvetica', 'bold', 10, C.terra);
  doc.text(pdfText(info.id === GENERAL ? 'IL LIBRO DI BENVENUTO' : 'IL LIBRO DI RICETTE').split('').join(' '), W / 2, 116, { align: 'center' });
  font('times', 'bold', title.length > 22 ? 34 : 44);
  const tl = doc.splitTextToSize(title, W - 2 * 28) as string[];
  doc.text(tl, W / 2, 138, { align: 'center', lineHeightFactor: 1.08 });
  const after = 138 + (tl.length - 1) * lineH(title.length > 22 ? 34 : 44, 1.08);
  font('times', 'italic', 15);
  doc.text(doc.splitTextToSize(pdfText(bookSubtitle(info)), W - 2 * 36) as string[], W / 2, after + 16, { align: 'center', lineHeightFactor: 1.35 });
  font('times', 'bold', 17, C.bianco);
  doc.text(pdfText(BRAND.name), W / 2, H - 26, { align: 'center' });
  font('helvetica', 'normal', 10, C.crema);
  doc.text(pdfText(BRAND.title), W / 2, H - 18, { align: 'center' });

  // --- prima di cominciare ---
  doc.addPage(); y = M + 8;
  font('helvetica', 'bold', 9, C.terra); doc.text('P R I M A   D I   C O M I N C I A R E', M, y); y += 8;
  font('times', 'bold', 24); para('Come trattare i funghi', 24, { k: 1.15, gap: 5 });
  font('helvetica', 'normal', 11);
  for (const n of COOK_NOTE) {
    doc.setFillColor(C.terra); doc.circle(M + 1.2, y + 2.6, 0.9, 'F');
    para(n, 11, { x: M + 6, width: TEXT - 6, gap: 2.5 });
  }
  y += 6;
  font('times', 'bold', 16); para('Quanto tempo hai?', 16, { gap: 3 });
  font('helvetica', 'normal', 11);
  for (const t of TIERS) para(`${t.label}: ${t.note}.`, 11, { gap: 1.5 });
  y += 6;
  font('times', 'bold', 16); para('Le ricette', 16, { gap: 3 });
  recipes.forEach((r, i) => {
    font('helvetica', 'normal', 10.5);
    const label = info.id === GENERAL ? `${r.mushroom}: ${r.title}` : r.title;
    const lines = doc.splitTextToSize(pdfText(label), TEXT - 14) as string[];
    if (y + lines.length * lineH(10.5) > BOTTOM) { doc.addPage(); y = M + 6; }
    doc.text(lines, M, y + 3.6, { lineHeightFactor: 1.42 });
    font('helvetica', 'bold', 10.5, C.oliva); doc.text(String(i + 3), W - M, y + 3.6, { align: 'right' });
    y += lines.length * lineH(10.5) + 1.2;
  });

  // --- una ricetta per pagina (o due, se è lunga) ---
  for (const r of recipes) {
    doc.addPage(); y = M + 4;
    font('helvetica', 'bold', 9, C.terra);
    doc.text(pdfText(`${info.id === GENERAL ? `${r.mushroom} · ` : ''}${recipeMeta(r)}`).toUpperCase(), M, y + 3); y += 9;
    font('times', 'bold', 23); para(r.title, 23, { k: 1.12, gap: 3 });
    if (r.intro) { font('times', 'italic', 12.5, '#5c5145'); para(r.intro, 12.5, { gap: 5 }); }
    doc.setDrawColor(C.crema); doc.setLineWidth(0.5); doc.line(M, y, W - M, y); y += 6;

    font('helvetica', 'bold', 9, C.oliva); doc.text('I N G R E D I E N T I', M, y + 3); y += 8;
    font('helvetica', 'normal', 10.5);
    for (const ing of r.ingredients) {
      doc.setFillColor(C.oliva); doc.circle(M + 1.1, y + 2.4, 0.75, 'F');
      para(ing, 10.5, { x: M + 5.5, width: TEXT - 5.5, gap: 0.9 });
    }
    y += 6;
    if (y + 20 > BOTTOM) { doc.addPage(); y = M + 6; }
    font('helvetica', 'bold', 9, C.oliva); doc.text('P R E P A R A Z I O N E', M, y + 3); y += 8;
    r.steps.forEach((s, i) => {
      font('helvetica', 'normal', 10.5);
      if (y + Math.min(heightOf(s, 10.5, TEXT - 9), 3 * lineH(10.5)) > BOTTOM) { doc.addPage(); y = M + 6; }
      font('times', 'bold', 15, C.terra); doc.text(String(i + 1), M, y + 4.6);
      font('helvetica', 'normal', 10.5); para(s, 10.5, { x: M + 9, width: TEXT - 9, gap: 2.6 });
    });
    if (r.tip) {
      font('helvetica', 'normal', 10.5);
      const h = heightOf(r.tip, 10.5, TEXT - 12) + 13;
      y += 3;
      if (y + h > BOTTOM) { doc.addPage(); y = M + 6; }
      doc.setFillColor(C.carta); doc.roundedRect(M, y, TEXT, h, 2.5, 2.5, 'F');
      doc.setFillColor(C.terra); doc.rect(M, y, 1.4, h, 'F');
      font('helvetica', 'bold', 8.5, C.terra); doc.text('I L   C O N S I G L I O', M + 6, y + 6.5);
      y += 8.5;
      font('helvetica', 'normal', 10.5); para(r.tip, 10.5, { x: M + 6, width: TEXT - 12 });
    }
  }

  // --- piè di pagina, dalla seconda pagina ---
  const pages = doc.getNumberOfPages();
  for (let p = 2; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(C.crema); doc.setLineWidth(0.3); doc.line(M, H - 16, W - M, H - 16);
    font('helvetica', 'normal', 8.5, '#6e6253');
    doc.text(pdfText(`${BRAND.name} · ${title}`), M, H - 11);
    doc.text(String(p), W - M, H - 11, { align: 'right' });
  }
  return doc.output('blob');
}
