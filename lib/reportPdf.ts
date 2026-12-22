import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { fmtMoney, type Report } from './report';

/** Cores tiradas do relatório modelo da LuxeClean. */
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = {
  page: hex('#faf5f0'),
  title: hex('#2e2925'),
  sub: hex('#766d64'),
  gold: hex('#c2a36e'),
  note: hex('#947d53'),
  head: hex('#f2ebde'),
  headText: hex('#72613f'),
  body: hex('#2e2925'),
  line: hex('#e3d9c7'),
  total: hex('#f0e3cf'),
  foot: hex('#a09891'),
};

/** Só caracteres que as fontes padrão do PDF conseguem escrever. */
const clean = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7E\xA0-\xFF€£…·—–]/g, '');

const W = 595.28;
const H = 841.89;
const X0 = 57;
const X1 = 538;
const COL2 = 403; // borda direita de "Recebimentos"
const COL3 = 527; // borda direita de "Total recebido"
const PAD = 11;
const ROW = 27;

/** Gera o PDF (A4) do relatório. `logo` é o PNG do logo LC. */
export async function reportPdf(r: Report, generated: string, logo?: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${r.title} — ${r.subtitle}`);
  doc.setAuthor('LuxeClean');
  const times = await doc.embedFont(StandardFonts.TimesRoman);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const img = logo ? await doc.embedPng(logo) : null;

  const newPage = () => {
    const p = doc.addPage([W, H]);
    p.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.page });
    return p;
  };
  const center = (p: PDFPage, text: string, font: PDFFont, size: number, yTop: number, color = C.body) =>
    p.drawText((text = clean(text)), { x: (W - font.widthOfTextAtSize(text, size)) / 2, y: H - yTop, size, font, color });
  const right = (p: PDFPage, text: string, font: PDFFont, size: number, xr: number, yTop: number, color = C.body) =>
    p.drawText((text = clean(text)), { x: xr - font.widthOfTextAtSize(text, size), y: H - yTop, size, font, color });

  let page = newPage();
  // cabeçalho
  if (img) {
    const w = 97;
    const h = (img.height / img.width) * w;
    page.drawImage(img, { x: (W - w) / 2, y: H - 50 - h, width: w, height: h });
  }
  center(page, r.title, times, 23, 188, C.title);
  center(page, r.subtitle, italic, 13, 211, C.sub);
  page.drawRectangle({ x: (W - 68) / 2, y: H - 228.5, width: 68, height: 1.3, color: C.gold });
  let y = 236; // topo da próxima coisa
  if (r.note) {
    center(page, r.note, helv, 8.5, 247, C.note);
    y = 265;
  } else y = 250;

  const header = (p: PDFPage, top: number) => {
    p.drawRectangle({ x: X0, y: H - top - ROW, width: X1 - X0, height: ROW, color: C.head });
    const base = top + 17.5;
    p.drawText('Cliente', { x: X0 + PAD, y: H - base, size: 9.5, font: bold, color: C.headText });
    right(p, 'Recebimentos', bold, 9.5, COL2, base, C.headText);
    right(p, 'Total recebido', bold, 9.5, COL3, base, C.headText);
    return top + ROW;
  };
  y = header(page, y);

  if (!r.rows.length) {
    center(page, 'Nenhum recebimento registrado neste período.', helv, 10.5, y + 17, C.sub);
    y += ROW;
  }
  r.rows.forEach((row, i) => {
    if (y + ROW > H - 90) {
      page = newPage();
      y = header(page, 50);
    }
    const base = y + 17.8;
    p_text(page, row.name, helv, 11, X0 + PAD, base, 250);
    right(page, String(row.count), helv, 11, COL2, base);
    right(page, fmtMoney(row.total, r.currency), helv, 11, COL3, base);
    y += ROW;
    if (i < r.rows.length - 1) page.drawLine({ start: { x: X0, y: H - y }, end: { x: X1, y: H - y }, thickness: 0.5, color: C.line });
  });

  // total
  if (y + 36 > H - 60) {
    page = newPage();
    y = 50;
  }
  page.drawRectangle({ x: X0, y: H - y - 2.2, width: X1 - X0, height: 2.2, color: C.gold });
  y += 2.2;
  page.drawRectangle({ x: X0, y: H - y - 33, width: X1 - X0, height: 33, color: C.total });
  const tb = y + 21.5;
  page.drawText('Total', { x: X0 + PAD, y: H - tb, size: 13.5, font: bold, color: C.title });
  right(page, String(r.count), bold, 13.5, COL2, tb, C.title);
  right(page, fmtMoney(r.total, r.currency), bold, 13.5, COL3, tb, C.title);

  // rodapé em todas as páginas
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const text = pages.length > 1 ? `${generated} · página ${i + 1} de ${pages.length}` : generated;
    center(p, text, helv, 7.5, 809, C.foot);
  });
  return doc.save();

  function p_text(p: PDFPage, text: string, font: PDFFont, size: number, x: number, yTop: number, max: number) {
    let t = (text = clean(text));
    while (font.widthOfTextAtSize(t, size) > max && t.length > 1) t = t.slice(0, -1);
    if (t !== text) t = t.slice(0, -1) + '…';
    p.drawText(t, { x, y: H - yTop, size, font, color: C.body });
  }
}
