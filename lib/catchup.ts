import type { Client, Payment } from './types';
import { effectiveDate, nextDueDate } from './schedule';

type Freq = Pick<Client, 'freq_type' | 'freq_value' | 'status'>;
type Row = Pick<Payment, 'due_date' | 'status'>;

/** Último vencimento lançado (no empate de data, o que ainda está em aberto). */
export function lastRow<T extends Row>(rows: T[]): T | undefined {
  return [...rows].sort((a, b) => b.due_date.localeCompare(a.due_date) || Number(a.status === 'received') - Number(b.status === 'received'))[0];
}

/**
 * Cada vencimento é um pagamento próprio: quem não pagou duas vezes tem dois atrasados.
 * Devolve as datas que faltam lançar até existir um recebimento em aberto de hoje em diante.
 */
export function missingDates(c: Freq, rows: Row[], today: string, limit = 400): string[] {
  const last = lastRow(rows);
  if (c.status !== 'active' || !last) return [];
  const out: string[] = [];
  let d = last.due_date;
  let need = last.status === 'received';
  while ((need || d < today) && out.length < limit) {
    d = nextDueDate(d, c);
    out.push(d);
    need = false;
  }
  return out;
}

/**
 * Ao reativar um cliente, os vencimentos do período pausado são pulados
 * (o que já estava atrasado antes da pausa continua devendo).
 */
export function resumePlan(c: Pick<Client, 'freq_type' | 'freq_value'>, rows: Payment[], today: string): { move?: Payment; date: string } | null {
  const last = lastRow(rows);
  if (!last || (last.status !== 'received' && last.due_date >= today)) return null;
  let d = last.due_date;
  for (let i = 0; i < 4000 && (d < today || d === last.due_date); i++) d = nextDueDate(d, c);
  const movable = last.status !== 'received' && effectiveDate(last) < today;
  return movable ? { move: last, date: d } : { date: d };
}
