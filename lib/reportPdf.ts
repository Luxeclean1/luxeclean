import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { fmtMoney, type Change, type Report } from './report';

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
  card: hex('#f5eee4'),
  up: hex('#1e7a6f'),
  down: hex('#c2301f'),
  barOff: hex('#e6d8bf'),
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

  // evolução: cartão com frase, 3 flechas e mini gráfico dos últimos 6 meses
  y = evolutionCard(page, y);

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

  function rounded(p: PDFPage, x: number, yTop: number, w: number, h: number, r: number, color: ReturnType<typeof hex>) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    p.drawSvgPath(`M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r} V ${h - r} Q ${w} ${h} ${w - r} ${h} H ${r} Q 0 ${h} 0 ${h - r} V ${r} Q 0 0 ${r} 0 Z`, { x, y: H - yTop, color });
  }

  function evolutionCard(p: PDFPage, top: number): number {
    const e = r.evo;
    const h = 150;
    rounded(p, X0, top, X1 - X0, h, 10, C.card);
    p.drawText('EVOLUÇÃO', { x: X0 + 16, y: H - (top + 20), size: 7.5, font: bold, color: C.note });
    const vs = clean(e.first ? '' : `comparado com ${e.versus}`);
    if (vs) p.drawText(vs, { x: X1 - 16 - helv.widthOfTextAtSize(vs, 7.5), y: H - (top + 20), size: 7.5, font: helv, color: C.foot });
    // frase em destaque
    let sentence = clean(e.sentence);
    const maxW = X1 - X0 - 32;
    while (italic.widthOfTextAtSize(sentence, 12.5) > maxW && sentence.length > 4) sentence = sentence.slice(0, -2) + '…';
    p.drawText(sentence, { x: X0 + 16, y: H - (top + 40), size: 12.5, font: italic, color: C.title });

    // 3 indicadores
    const left = X0 + 8;
    const areaW = 300;
    if (e.first) {
      center2(p, 'Primeiro período registrado', italic, 13, left + areaW / 2, top + 88, C.sub);
      center2(p, 'A comparação aparece no próximo relatório.', helv, 8, left + areaW / 2, top + 104, C.foot);
    } else {
      const col = areaW / 3;
      indicator(p, left + col * 0.5, top, e.received, 'Recebido', 'pct', `antes: ${fmtMoney(e.received.before, r.currency)}`);
      indicator(p, left + col * 1.5, top, e.payers, 'Clientes que pagaram', 'diff', `antes: ${e.payers.before}`);
      indicator(p, left + col * 2.5, top, e.ticket, 'Média por recebimento', 'pct', `antes: ${fmtMoney(e.ticket.before, r.currency)}`);
    }

    // mini gráfico
    const cx0 = X0 + 318;
    const cx1 = X1 - 18;
    const cTop = top + 62;
    const cBot = top + 124;
    const gap = 7;
    const bw = (cx1 - cx0 - gap * (e.bars.length - 1)) / e.bars.length;
    const max = Math.max(...e.bars.map((b) => b.value), 1);
    const maxI = e.bars.findIndex((b) => b.value === max);
    e.bars.forEach((b, i) => {
      const bh = b.value > 0 ? Math.max(3, ((cBot - cTop) * b.value) / max) : 1.5;
      const x = cx0 + i * (bw + gap);
      rounded(p, x, cBot - bh, bw, bh, 3, b.current ? C.gold : C.barOff);
      const lab = clean(b.label);
      p.drawText(lab, { x: x + (bw - helv.widthOfTextAtSize(lab, 7)) / 2, y: H - (cBot + 11), size: 7, font: b.current ? bold : helv, color: b.current ? C.headText : C.foot });
      if (i === maxI && b.value > 0) {
        const v = fmtMoney(b.value, r.currency);
        const vw = helv.widthOfTextAtSize(v, 6.5);
        const vx = Math.min(Math.max(x + (bw - vw) / 2, cx0 - 6), cx1 + 6 - vw);
        p.drawText(v, { x: vx, y: H - (cBot - bh - 5), size: 6.5, font: helv, color: C.headText });
      }
    });
    return top + h + 16;
  }

  function center2(p: PDFPage, text: string, font: PDFFont, size: number, cx: number, yTop: number, color: ReturnType<typeof hex>) {
    text = clean(text);
    p.drawText(text, { x: cx - font.widthOfTextAtSize(text, size) / 2, y: H - yTop, size, font, color });
  }

  function indicator(p: PDFPage, cx: number, top: number, c: Change, label: string, mode: 'pct' | 'diff', before: string) {
    const sign = Math.sign(mode === 'pct' ? (c.pct ?? c.diff) : c.diff);
    const color = sign > 0 ? C.up : sign < 0 ? C.down : C.note;
    const num = mode === 'pct' ? (c.pct === null ? (c.diff ? 'novo' : '0%') : `${c.pct > 0 ? '+' : ''}${c.pct}%`) : `${c.diff > 0 ? '+' : ''}${c.diff}`;
    const size = 17;
    const tw = bold.widthOfTextAtSize(num, size);
    const aw = 13;
    const total = aw + 6 + tw;
    const x = cx - total / 2;
    const base = top + 86;
    // flecha
    if (sign > 0) p.drawSvgPath(`M ${aw / 2} 0 L ${aw} 11 L 0 11 Z`, { x, y: H - (base - 12.5), color });
    else if (sign < 0) p.drawSvgPath(`M 0 0 L ${aw} 0 L ${aw / 2} 11 Z`, { x, y: H - (base - 12.5), color });
    else {
      p.drawRectangle({ x, y: H - (base - 8.5), width: aw, height: 2.2, color });
      p.drawRectangle({ x, y: H - (base - 3.5), width: aw, height: 2.2, color });
    }
    p.drawText(num, { x: x + aw + 6, y: H - base, size, font: bold, color });
    center2(p, label, bold, 7.5, cx, top + 102, C.headText);
    center2(p, before, helv, 7, cx, top + 114, C.foot);
  }

  function p_text(p: PDFPage, text: string, font: PDFFont, size: number, x: number, yTop: number, max: number) {
    let t = (text = clean(text));
    while (font.widthOfTextAtSize(t, size) > max && t.length > 1) t = t.slice(0, -1);
    if (t !== text) t = t.slice(0, -1) + '…';
    p.drawText(t, { x, y: H - yTop, size, font, color: C.body });
  }
}
