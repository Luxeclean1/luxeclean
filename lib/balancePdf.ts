import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { fmtMoney } from './report';
import { hoursLabel, type Balance, type TeamReport } from './balance';

/** Mesmas cores do relatório modelo da LuxeClean. */
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = {
  page: hex('#faf5f0'), title: hex('#2e2925'), sub: hex('#766d64'), gold: hex('#c2a36e'), note: hex('#947d53'),
  head: hex('#f2ebde'), headText: hex('#72613f'), line: hex('#e3d9c7'), total: hex('#f0e3cf'), foot: hex('#a09891'),
  card: hex('#f5eee4'), up: hex('#1e7a6f'), down: hex('#c2301f'),
};
type Color = ReturnType<typeof hex>;
const clean = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7E\xA0-\xFF€£…·—–]/g, '');

const W = 595.28;
const H = 841.89;
const X0 = 57;
const X1 = 538;
const PAD = 11;
const ROW = 23;

async function sheet(title: string, subtitle: string, note: string | null, logo?: Uint8Array | ArrayBuffer) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${title} — ${subtitle}`);
  doc.setAuthor('LuxeClean');
  const times = await doc.embedFont(StandardFonts.TimesRoman);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const img = logo ? await doc.embedPng(logo) : null;

  let page!: PDFPage;
  let y = 0;
  const newPage = () => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: C.page });
    y = 50;
  };
  const text = (t: string, x: number, yTop: number, font: PDFFont, size: number, color: Color = C.title) =>
    page.drawText(clean(t), { x, y: H - yTop, size, font, color });
  const right = (t: string, xr: number, yTop: number, font: PDFFont, size: number, color: Color = C.title) =>
    text(t, xr - font.widthOfTextAtSize(clean(t), size), yTop, font, size, color);
  const center = (t: string, cx: number, yTop: number, font: PDFFont, size: number, color: Color = C.title) =>
    text(t, cx - font.widthOfTextAtSize(clean(t), size) / 2, yTop, font, size, color);
  const fit = (t: string, font: PDFFont, size: number, max: number) => {
    let s = clean(t);
    if (font.widthOfTextAtSize(s, size) <= max) return s;
    while (s.length > 1 && font.widthOfTextAtSize(s + '…', size) > max) s = s.slice(0, -1);
    return s + '…';
  };
  const rect = (x: number, yTop: number, w: number, h: number, color: Color) => page.drawRectangle({ x, y: H - yTop - h, width: w, height: h, color });
  const room = (need: number) => {
    if (y + need <= H - 40) return false;
    newPage();
    return true;
  };

  newPage();
  if (img) {
    const w = 70;
    const h = (img.height / img.width) * w;
    page.drawImage(img, { x: (W - w) / 2, y: H - 32 - h, width: w, height: h });
  }
  center(title, W / 2, 132, times, 22);
  center(subtitle, W / 2, 153, italic, 13, C.sub);
  rect((W - 68) / 2, 164, 68, 1.3, C.gold);
  if (note) center(note, W / 2, 181, helv, 8.5, C.note);
  y = note ? 196 : 184;

  /** Tabela: primeira coluna à esquerda, as outras alinhadas à direita nas posições dadas. */
  const table = (head: string[], rights: number[], rows: string[][], total: string[], empty: string) => {
    const header = () => {
      rect(X0, y, X1 - X0, ROW, C.head);
      text(head[0], X0 + PAD, y + 15.5, bold, 9.5, C.headText);
      head.slice(1).forEach((h, i) => right(h, rights[i], y + 15.5, bold, 9.5, C.headText));
      y += ROW;
    };
    room(ROW * 3);
    header();
    if (!rows.length) {
      center(empty, W / 2, y + 15.5, helv, 10, C.sub);
      y += ROW;
    }
    rows.forEach((r, i) => {
      if (room(ROW)) header();
      text(fit(r[0], helv, 10.5, 230), X0 + PAD, y + 15.5, helv, 10.5);
      r.slice(1).forEach((v, j) => right(v, rights[j], y + 15.5, helv, 10.5));
      y += ROW;
      if (i < rows.length - 1) page.drawLine({ start: { x: X0, y: H - y }, end: { x: X1, y: H - y }, thickness: 0.5, color: C.line });
    });
    room(36);
    rect(X0, y, X1 - X0, 2.2, C.gold);
    y += 2.2;
    rect(X0, y, X1 - X0, 28, C.total);
    text(total[0], X0 + PAD, y + 18.5, bold, 12.5);
    total.slice(1).forEach((v, i) => right(v, rights[i], y + 18.5, bold, 12.5));
    y += 28;
  };

  const finish = (generated: string) => {
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      page = p;
      center(pages.length > 1 ? `${generated} · página ${i + 1} de ${pages.length}` : generated, W / 2, 815, helv, 7.5, C.foot);
    });
    return doc.save();
  };

  return {
    fonts: { times, italic, helv, bold },
    text, right, center, rect, room, table, finish,
    get y() { return y; },
    set y(v: number) { y = v; },
  };
}

/** Relatório de pagamentos da equipe, no formato do relatório do ponto. */
export async function teamPdf(r: TeamReport, generated: string, logo?: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const s = await sheet('Relatório de pagamentos', r.subtitle, r.note, logo);
  s.table(
    ['Funcionário', 'Horas no mês', 'Total pago'].map((h) => (r.subtitle === 'Últimos 30 dias' && h === 'Horas no mês' ? 'Horas' : h)),
    [403, 527],
    r.rows.map((x) => [x.name, hoursLabel(x.hours), fmtMoney(x.total, 'GBP')]),
    ['Total', hoursLabel(r.hours), fmtMoney(r.total, 'GBP')],
    'Nenhum pagamento registrado neste período.',
  );
  return s.finish(generated);
}

/** Relatório final: quanto entrou, quanto saiu e quanto sobrou. */
export async function balancePdf(b: Balance, generated: string, logo?: Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  const s = await sheet('Entrada e saída', b.subtitle, b.note, logo);
  const { italic, helv, bold } = s.fonts;
  const money = (v: number) => fmtMoney(v, b.currency);

  // três números grandes
  const gap = 10;
  const w = (X1 - X0 - gap * 2) / 3;
  const top = s.y;
  const leftColor = b.left < 0 ? C.down : C.up;
  ([
    ['ENTROU', money(b.incoming.total), C.up],
    ['SAIU', money(b.outgoing.total), C.down],
    [b.left < 0 ? 'FALTOU' : 'SOBROU', money(Math.abs(b.left)), leftColor],
  ] as const).forEach(([label, value, color], i) => {
    const x = X0 + i * (w + gap);
    s.rect(x, top, w, 62, i === 2 ? C.total : C.card);
    s.rect(x, top, w, 3, color);
    s.center(label, x + w / 2, top + 22, bold, 8, C.headText);
    s.center(value, x + w / 2, top + 46, bold, 17, color);
  });
  s.y = top + 74;

  // duas barras: dá para comparar de olho
  const max = Math.max(b.incoming.total, b.outgoing.total, 1);
  ([['Entrada', b.incoming.total, C.up], ['Saída', b.outgoing.total, C.down]] as const).forEach(([label, v, color]) => {
    s.text(label, X0, s.y + 9, helv, 9, C.sub);
    s.rect(X0 + 50, s.y, X1 - X0 - 50, 11, C.head);
    if (v > 0) s.rect(X0 + 50, s.y, Math.max(3, ((X1 - X0 - 50) * v) / max), 11, color);
    s.y += 14;
  });
  const sentence =
    b.incoming.total === 0 && b.outgoing.total === 0 ? 'Sem movimento neste período.'
    : b.missing === 'in' ? 'Atenção: nenhum recebimento lançado neste período.'
    : b.missing === 'out' ? 'Atenção: nenhum pagamento à equipe neste período.'
    : b.left >= 0 ? `Depois de pagar a equipe, sobraram ${money(b.left)}.`
    : `A saída foi ${money(-b.left)} maior que a entrada.`;
  s.center(sentence, W / 2, s.y + 16, italic, 12.5);
  s.y += 28;

  // últimos 6 meses
  s.room(90);
  const t = s.y;
  s.text('ÚLTIMOS 6 MESES', X0, t + 8, bold, 7.5, C.note);
  s.text('entrada', X1 - 82, t + 8, helv, 7.5, C.up);
  s.text('saída', X1 - 30, t + 8, helv, 7.5, C.down);
  const base = t + 58;
  const mmax = Math.max(...b.months.flatMap((m) => [m.in, m.out]), 1);
  const slot = (X1 - X0) / b.months.length;
  b.months.forEach((m, i) => {
    const cx = X0 + slot * i + slot / 2;
    ([[m.in, C.up, -17], [m.out, C.down, 2]] as const).forEach(([v, color, dx]) => {
      const h = v > 0 ? Math.max(3, (36 * v) / mmax) : 1;
      s.rect(cx + dx, base - h, 15, h, color);
    });
    s.center(m.label, cx, base + 12, m.current ? bold : helv, 7.5, C.sub);
  });
  s.y = base + 30;

  s.table(['Entradas (clientes)', 'Recebimentos', 'Total'], [403, 527],
    b.incoming.rows.map((r) => [r.name, String(r.count), money(r.total)]),
    ['Total que entrou', String(b.incoming.count), money(b.incoming.total)],
    'Nenhum recebimento registrado neste período.');
  s.y += 14;
  s.table(['Saídas (equipe)', 'Horas', 'Total'], [403, 527],
    b.outgoing.rows.map((r) => [r.name, hoursLabel(r.hours), money(r.total)]),
    ['Total que saiu', hoursLabel(b.outgoing.hours), money(b.outgoing.total)],
    'Nenhum pagamento registrado neste período.');

  s.room(24);
  s.center('Saída = pagamentos da equipe registrados no sistema de ponto. Outras despesas não entram.', W / 2, s.y + 14, helv, 7.5, C.foot);
  return s.finish(generated);
}
