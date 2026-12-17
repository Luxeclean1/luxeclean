/**
 * Confere e arruma números de WhatsApp.
 * O WhatsApp quer: código do país + número, sem o 0 do começo e sem símbolos.
 * Ex.: 07700 900123 (Reino Unido) → 447700900123; +55 (011) 98765-4321 → 5511987654321.
 */
export type PhoneStatus = 'empty' | 'ok' | 'fixed' | 'warn' | 'short' | 'long' | 'invalid';

export interface PhoneCheck {
  status: PhoneStatus;
  /** Número pronto para o WhatsApp (só dígitos, com código do país). */
  value: string;
  /** Como mostrar: +44 7700 900123 */
  display: string;
  country: string | null;
  /** O que foi ajustado ou o que está errado, em palavras simples. */
  note: string;
}

const digits = (s: string) => s.replace(/\D/g, '');

export function checkPhone(raw: string): PhoneCheck {
  let d = digits(raw);
  const fixes: string[] = [];
  if (!d) return { status: 'empty', value: '', display: '', country: null, note: '' };

  if (d.startsWith('00')) {
    d = d.slice(2);
    fixes.push('tirei o 00 do começo');
  }
  // celular do Reino Unido digitado do jeito local: 07xxx xxxxxx ou 7xxx xxxxxx
  if (d.length === 11 && d.startsWith('07')) {
    d = `44${d.slice(1)}`;
    fixes.push('tirei o 0 e coloquei o +44 do Reino Unido');
  } else if (d.length === 10 && d.startsWith('7')) {
    d = `44${d}`;
    fixes.push('coloquei o +44 do Reino Unido');
  }
  // 0 sobrando depois do código do país (muito comum)
  if (d.startsWith('440')) {
    d = `44${d.slice(3)}`;
    fixes.push('tirei o 0 depois do 44, o WhatsApp não usa');
  }
  if (d.startsWith('550')) {
    d = `55${d.slice(3)}`;
    fixes.push('tirei o 0 depois do 55, o WhatsApp não usa');
  }
  const fixedNote = fixes.length ? capitalize(fixes.join(' e ')) + '.' : '';

  // Reino Unido: 44 + 10 dígitos, celular começa com 7
  if (d.startsWith('44')) {
    const need = 12;
    if (d.length < need) return { status: 'short', value: d, display: fmtUK(d), country: 'Reino Unido', note: `Faltam ${need - d.length} ${need - d.length === 1 ? 'número' : 'números'}.` };
    if (d.length > need) return { status: 'long', value: d, display: fmtUK(d), country: 'Reino Unido', note: `Tem ${d.length - need} ${d.length - need === 1 ? 'número' : 'números'} a mais.` };
    if (d[2] !== '7') return { status: 'warn', value: d, display: fmtUK(d), country: 'Reino Unido', note: 'Não parece celular: no Reino Unido o celular começa com 7 (07…).' };
    return { status: fixes.length ? 'fixed' : 'ok', value: d, display: fmtUK(d), country: 'Reino Unido', note: fixedNote || 'Número certo.' };
  }
  // Brasil: 55 + DDD (2) + 9 dígitos no celular
  if (d.startsWith('55')) {
    if (d.length < 12) return { status: 'short', value: d, display: fmtBR(d), country: 'Brasil', note: `Faltam ${13 - d.length} números (DDD + celular com 9).` };
    if (d.length > 13) return { status: 'long', value: d, display: fmtBR(d), country: 'Brasil', note: `Tem ${d.length - 13} ${d.length - 13 === 1 ? 'número' : 'números'} a mais.` };
    if (d.length === 12 || d[4] !== '9') return { status: 'warn', value: d, display: fmtBR(d), country: 'Brasil', note: 'Parece telefone fixo: celular no Brasil tem o 9 na frente.' };
    return { status: fixes.length ? 'fixed' : 'ok', value: d, display: fmtBR(d), country: 'Brasil', note: fixedNote || 'Número certo.' };
  }
  // começou com 0 e não deu para saber o país
  if (d.startsWith('0')) return { status: 'invalid', value: d, display: d, country: null, note: 'Coloque o código do país no lugar do 0: 44 para Reino Unido, 55 para Brasil.' };
  if (d.length < 10) return { status: 'short', value: d, display: `+${d}`, country: null, note: 'Digite com o código do país: 44 para Reino Unido, 55 para Brasil.' };
  if (d.length > 15) return { status: 'long', value: d, display: `+${d}`, country: null, note: 'Número longo demais.' };
  return { status: fixes.length ? 'fixed' : 'ok', value: d, display: `+${d}`, country: 'Outro país', note: fixedNote || 'Confira se o código do país está certo.' };
}

/** Pode ser salvo? (certo, ajustado ou com aviso leve) */
export const isUsable = (c: PhoneCheck) => c.status === 'ok' || c.status === 'fixed' || c.status === 'warn';

function fmtUK(d: string) {
  const r = d.slice(2);
  return `+44 ${r.slice(0, 4)} ${r.slice(4)}`.trim();
}
function fmtBR(d: string) {
  const r = d.slice(2);
  const ddd = r.slice(0, 2);
  const n = r.slice(2);
  const split = n.length > 4 ? `${n.slice(0, n.length - 4)}-${n.slice(-4)}` : n;
  return `+55 ${ddd} ${split}`.trim();
}
function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
