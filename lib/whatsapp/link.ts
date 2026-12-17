import type { Client, Payment } from '../types';
import { dateBR, money } from '../schedule';

/** Fase 1: abre o WhatsApp do cliente com a mensagem já preenchida (link wa.me). */
export function chargeMessage(c: Client, p: Payment): string {
  const date = dateBR(p.postponed_to ?? p.due_date);
  return `Oi ${c.name.split(' ')[0]}, tudo bem? Passando para lembrar do pagamento de ${money(p.amount, p.currency)} com vencimento em ${date}. Obrigado!`;
}

export function onlyDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function chargeLink(c: Client, p: Payment): string | null {
  if (!c.whatsapp) return null;
  const n = onlyDigits(c.whatsapp);
  if (n.length < 10) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(chargeMessage(c, p))}`;
}
