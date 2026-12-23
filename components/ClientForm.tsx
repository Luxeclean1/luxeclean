'use client';

import { useEffect, useState } from 'react';
import type { Client, ClientInput, FreqType } from '@/lib/types';
import { useData } from '@/lib/data';
import { missingDates } from '@/lib/catchup';
import { nextColor } from '@/lib/colors';
import { dateBR, money } from '@/lib/schedule';
import { Avatar, Sheet } from './ui';

/** O que o usuário escolhe na tela; "30 dias" e "outro" são gravados como "a cada X dias". */
type FreqChoice = 'daily' | 'weekly' | 'biweekly' | 'days30' | 'monthly' | 'other';
const FREQS: { value: FreqChoice; label: string }[] = [
  { value: 'daily', label: 'Todo dia' },
  { value: 'weekly', label: 'Toda semana' },
  { value: 'biweekly', label: '15 em 15 dias' },
  { value: 'days30', label: '30 em 30 dias' },
  { value: 'monthly', label: 'Todo mês' },
  { value: 'other', label: 'Outro' },
];

function choiceOf(c: Client): FreqChoice {
  if (c.freq_type === 'monthly_day') return 'monthly';
  if (c.freq_type === 'every_x_days') return c.freq_value === 30 ? 'days30' : 'other';
  return c.freq_type;
}

interface FormState {
  name: string;
  amount: string;
  freq: FreqChoice;
  days: string; // só no "Outro"
  date: string;
  notes: string;
}

export function ClientFormSheet({ open, onClose, client }: { open: boolean; onClose: () => void; client?: Client }) {
  const { clients, addClient, updateClient, today } = useData();
  const [f, setF] = useState<FormState>({ name: '', amount: '', freq: 'weekly', days: '', date: today, notes: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  // a cor é escolhida pelo app; quem já tem cor continua com a dela
  const color = client?.color ?? nextColor(clients);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setF({
      name: client?.name ?? '',
      amount: client ? client.amount.toFixed(2) : '',
      freq: client ? choiceOf(client) : 'weekly',
      days: client?.freq_type === 'every_x_days' && client.freq_value !== 30 ? String(client.freq_value) : '',
      date: client?.next_due_date ?? today,
      notes: client?.notes ?? '',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, client?.id]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const amount = parseAmount(f.amount);
  const days = Number(f.days);
  const okAmount = Number.isFinite(amount) && amount > 0;
  const okDays = f.freq !== 'other' || (Number.isInteger(days) && days >= 1 && days <= 365);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err: typeof errors = {};
    if (!f.name.trim()) err.name = 'Digite o nome do cliente.';
    if (!okAmount) err.amount = 'Digite um valor maior que zero.';
    if (!okDays) err.days = 'Digite de 1 a 365 dias.';
    if (!f.date) err.date = 'Escolha a data.';
    const firstKey = (Object.keys(err) as (keyof FormState)[])[0];
    if (firstKey) {
      setErrors(err);
      const el = document.getElementById(`cl-${firstKey}`);
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    const sameDate = client?.next_due_date === f.date;
    const input: ClientInput = {
      name: f.name.trim(),
      whatsapp: client?.whatsapp ?? null,
      amount: Math.round(amount * 100) / 100,
      currency: 'GBP',
      ...freqOf(f.freq, days, f.date, sameDate ? client : undefined),
      // editando: a data mostrada é a do próximo recebimento; se não mudou, o calendário fica como está
      first_due_date: client && sameDate ? client.first_due_date : f.date,
      notes: f.notes.trim() || null,
      color,
      emoji: client?.emoji ?? '',
      auto_remind_client: client?.auto_remind_client ?? false,
    };
    if (client) updateClient(client.id, input);
    else addClient(input);
    onClose();
  }

  const Err = ({ k }: { k: keyof FormState }) => (errors[k] ? <p className="mt-1.5 text-sm text-bad">{errors[k]}</p> : null);

  // data no passado: avisa quantos vencimentos entram como atrasados
  const past = !client && okDays && f.date && f.date < today
    ? missingDates({ ...freqOf(f.freq, days, f.date), status: 'active' }, [{ due_date: f.date, status: 'pending' }], today).length
    : 0;
  const label = f.freq === 'other' ? `a cada ${days} dias` : { daily: 'todo dia', weekly: 'toda semana', biweekly: 'de 15 em 15 dias', days30: 'de 30 em 30 dias', monthly: `todo dia ${Number(f.date.slice(8, 10))} do mês` }[f.freq];

  return (
    <Sheet open={open} onClose={onClose} title={client ? 'Editar cliente' : 'Novo cliente'}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <label className="label" htmlFor="cl-name">Nome</label>
          <div className="flex items-center gap-3">
            <Avatar name={f.name} color={color} size={50} />
            <input id="cl-name" className="input" autoComplete="off" placeholder="Maria Oliveira" value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
          </div>
          <Err k="name" />
        </div>

        <div>
          <label className="label" htmlFor="cl-amount">Quanto vai receber</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted-fg">£</span>
            <input id="cl-amount" inputMode="decimal" autoComplete="off" className="input !pl-9 font-bold" placeholder="0.00" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.,]/g, ''))} />
          </div>
          <Err k="amount" />
        </div>

        <div role="group" aria-labelledby="cl-freq">
          <span id="cl-freq" className="label">De quanto em quanto tempo</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FREQS.map(({ value, label: text }) => (
              <button
                type="button"
                key={value}
                aria-pressed={f.freq === value}
                onClick={() => set('freq', value)}
                className={`min-h-[46px] rounded-2xl px-2 text-sm font-bold transition active:scale-95 ${f.freq === value ? 'bg-primary text-primary-fg' : 'bg-accent text-fg hover:bg-muted'}`}
              >
                {text}
              </button>
            ))}
          </div>
          {f.freq === 'other' && (
            <div className="mt-3 flex items-center gap-2 text-sm font-bold">
              A cada
              <input id="cl-days" inputMode="numeric" className="input !w-20 text-center" placeholder="10" aria-label="Número de dias" value={f.days} onChange={(e) => set('days', e.target.value.replace(/\D/g, '').slice(0, 3))} />
              dias
            </div>
          )}
          <Err k="days" />
        </div>

        <div>
          <label className="label" htmlFor="cl-date">{client ? 'Data do próximo recebimento' : 'Data do primeiro recebimento'}</label>
          <input id="cl-date" type="date" className="input" value={f.date} onChange={(e) => set('date', e.target.value)} />
          <Err k="date" />
        </div>

        <div>
          <label className="label" htmlFor="cl-notes">Observação <span className="font-normal">(opcional)</span></label>
          <input id="cl-notes" className="input" autoComplete="off" placeholder="Paga por transferência" value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={300} />
        </div>

        <div>
          {okAmount && okDays && f.date && (
            <p className="mb-3 text-center text-sm text-muted-fg" aria-live="polite">
              <b className="text-fg">{money(amount, 'GBP')}</b> {label}, a partir de {dateBR(f.date)}
            </p>
          )}
          {past > 0 && (
            <p className="mb-3 text-center text-sm font-bold text-warn">
              Essa data já passou: {past === 1 ? 'entra 1 pagamento atrasado' : `entram ${past} pagamentos atrasados`}.
            </p>
          )}
          <button type="submit" className="btn-primary w-full !py-4 !text-base">{client ? 'Salvar' : 'Adicionar cliente'}</button>
        </div>
      </form>
    </Sheet>
  );
}

/** Traduz a escolha da tela para a regra do calendário. No mensal, o dia sai da própria data. */
export function freqOf(choice: FreqChoice, days: number, date: string, unchanged?: Client): { freq_type: FreqType; freq_value: number | null } {
  if (choice === 'monthly') {
    // "dia 31" num mês curto aparece como 28/30: sem mexer na data, continua valendo o 31
    const keep = unchanged?.freq_type === 'monthly_day' ? unchanged.freq_value : null;
    return { freq_type: 'monthly_day', freq_value: keep ?? Number(date.slice(8, 10)) };
  }
  if (choice === 'days30') return { freq_type: 'every_x_days', freq_value: 30 };
  if (choice === 'other') return { freq_type: 'every_x_days', freq_value: days };
  return { freq_type: choice, freq_value: null };
}

/** Aceita "150.50", "1,500.50" e também "150,50". */
export function parseAmount(raw: string): number {
  const t = raw.trim();
  if (!t) return NaN;
  if (/^\d+,\d{1,2}$/.test(t)) return Number(t.replace(',', '.'));
  return Number(t.replace(/,/g, ''));
}
