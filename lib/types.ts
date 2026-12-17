export type Currency = 'BRL' | 'GBP' | 'USD';
export type FreqType = 'daily' | 'every_x_days' | 'weekly' | 'biweekly' | 'monthly_day';
export type PaymentStatus = 'pending' | 'overdue' | 'received' | 'postponed';

export interface Client {
  id: string;
  name: string;
  whatsapp: string | null;
  amount: number;
  currency: Currency;
  freq_type: FreqType;
  /** X de "a cada X dias" ou o dia do mês (1–31) no mensal */
  freq_value: number | null;
  first_due_date: string; // YYYY-MM-DD
  next_due_date: string; // YYYY-MM-DD
  color: string;
  emoji: string;
  notes: string | null;
  status: 'active' | 'paused';
  auto_remind_client: boolean;
  created_at: string;
}

export interface Payment {
  id: string;
  client_id: string;
  due_date: string; // vencimento original
  amount: number;
  currency: Currency;
  status: PaymentStatus;
  received_at: string | null; // ISO
  postponed_to: string | null; // YYYY-MM-DD
  source: 'app' | 'whatsapp';
  created_at: string;
}

export interface Settings {
  timezone: string;
  reminder_time: string; // HH:MM — lembrete da manhã
  reminder_time_pm: string; // HH:MM — lembrete da tarde
  default_currency: Currency;
  admin_whatsapp: string | null;
  whatsapp_provider: 'none' | 'meta' | 'zapi' | 'evolution';
  dark_mode: boolean;
}

/** Fuso fixo do app: sempre Londres (UK). */
export const TIMEZONE = 'Europe/London';

export const DEFAULT_SETTINGS: Settings = {
  timezone: 'Europe/London',
  reminder_time: '09:00',
  reminder_time_pm: '15:00',
  default_currency: 'GBP',
  admin_whatsapp: null,
  whatsapp_provider: 'none',
  dark_mode: false,
};

export type ClientInput = Omit<Client, 'id' | 'created_at' | 'next_due_date' | 'status'> & {
  status?: Client['status'];
};
