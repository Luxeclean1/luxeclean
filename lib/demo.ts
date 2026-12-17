import type { Client, Currency, FreqType, Payment } from './types';
import { DEFAULT_SETTINGS } from './types';
import { addDays, nextDueDate, normalizeFirstDate, todayIn } from './schedule';

let seq = 0;
const id = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

interface Seed {
  name: string;
  emoji: string;
  color: string;
  amount: number;
    freq_type: FreqType;
  freq_value?: number;
  firstOffset: number; // dias a partir de hoje
  cutoffOffset: number; // datas antes disso já foram recebidas
  overdue?: boolean;
  paused?: boolean;
  whatsapp?: string;
  notes?: string;
}

/** Dados de exemplo, sempre relativos à data de hoje. */
export function buildDemoData() {
  const today = todayIn(DEFAULT_SETTINGS.timezone);
  const lateDay = Number(addDays(today, -4).slice(8, 10));
  const seeds: Seed[] = [
    { name: 'Ana Souza', emoji: '🧹', color: '#007834', amount: 45, freq_type: 'weekly', firstOffset: -56, cutoffOffset: 0, whatsapp: '447700900101', notes: 'Limpeza semanal, paga por transferência' },
    { name: 'Carlos Lima', emoji: '🏢', color: '#714CA6', amount: 160, freq_type: 'monthly_day', freq_value: lateDay, firstOffset: -65, cutoffOffset: -4, overdue: true, whatsapp: '447700900102', notes: 'Escritório, limpeza completa' },
    { name: 'João Silva', emoji: '⭐', color: '#0465AF', amount: 250, freq_type: 'every_x_days', freq_value: 10, firstOffset: -40, cutoffOffset: 0, whatsapp: '447700900103' },
    { name: 'Dona Lúcia', emoji: '☕', color: '#905300', amount: 12, freq_type: 'daily', firstOffset: -12, cutoffOffset: -1, whatsapp: '447700900104' },
    { name: 'Marcos Pereira', emoji: '🏠', color: '#9B3B6E', amount: 25, freq_type: 'every_x_days', freq_value: 3, firstOffset: -29, cutoffOffset: 0 },
    { name: 'Fernanda Rocha', emoji: '🌿', color: '#007A7C', amount: 30, freq_type: 'every_x_days', freq_value: 5, firstOffset: -23, cutoffOffset: 0, whatsapp: '447700900105' },
    { name: 'Bia Costa', emoji: '🌸', color: '#9B3B6E', amount: 85, freq_type: 'biweekly', firstOffset: -42, cutoffOffset: 0, whatsapp: '447700900106' },
    { name: 'Pedro Alves', emoji: '🚗', color: '#0465AF', amount: 120, freq_type: 'monthly_day', freq_value: 5, firstOffset: -70, cutoffOffset: 0, paused: true, notes: 'Pausado até voltar de viagem' },
  ];

  const clients: Client[] = [];
  const payments: Payment[] = [];

  for (const s of seeds) {
    const freq = { freq_type: s.freq_type, freq_value: s.freq_value ?? null };
    const first = normalizeFirstDate(addDays(today, s.firstOffset), s.freq_type, freq.freq_value);
    const cutoff = addDays(today, s.cutoffOffset);
    const clientId = id('c');
    const currency: Currency = 'GBP';

    let d = first;
    while (d < cutoff) {
      payments.push({
        id: id('p'),
        client_id: clientId,
        due_date: d,
        amount: s.amount,
        currency,
        status: 'received',
        received_at: `${d}T12:00:00.000Z`,
        postponed_to: null,
        source: 'app',
        created_at: `${d}T08:00:00.000Z`,
      });
      d = nextDueDate(d, freq);
    }
    payments.push({
      id: id('p'),
      client_id: clientId,
      due_date: d,
      amount: s.amount,
      currency,
      status: s.overdue ? 'overdue' : 'pending',
      received_at: null,
      postponed_to: null,
      source: 'app',
      created_at: new Date().toISOString(),
    });
    clients.push({
      id: clientId,
      name: s.name,
      whatsapp: s.whatsapp ?? null,
      amount: s.amount,
      currency,
      freq_type: s.freq_type,
      freq_value: freq.freq_value,
      first_due_date: first,
      next_due_date: d,
      color: s.color,
      emoji: s.emoji,
      notes: s.notes ?? null,
      status: s.paused ? 'paused' : 'active',
      auto_remind_client: false,
      created_at: `${first}T08:00:00.000Z`,
    });
  }

  return { clients, payments, settings: { ...DEFAULT_SETTINGS } };
}
