'use client';

import { useEffect, useState } from 'react';
import { CalendarClock, CalendarDays, CalendarRange, Repeat, Sun } from 'lucide-react';
import type { Client, ClientInput, Currency, FreqType } from '@/lib/types';
import { useData } from '@/lib/data';
import { checkPhone, isUsable } from '@/lib/phone';
import { PhoneField } from './PhoneField';
import { Avatar, Sheet } from './ui';

const FREQS: { value: FreqType; label: string; icon: React.ElementType }[] = [
  { value: 'daily', label: 'Diário', icon: Sun },
  { value: 'every_x_days', label: 'A cada X dias', icon: Repeat },
  { value: 'weekly', label: 'Semanal', icon: CalendarDays },
  { value: 'biweekly', label: 'Quinzenal', icon: CalendarRange },
  { value: 'monthly_day', label: 'Mensal', icon: CalendarClock },
];
export const COLORS = ['#007834', '#0465AF', '#714CA6', '#9B3B6E', '#905300', '#007A7C'];

interface FormState {
  name: string;
  whatsapp: string;
  amount: string;
  currency: Currency;
  freq_type: FreqType;
  freq_value: string;
  first_due_date: string;
  notes: string;
  color: string;
  emoji: string;
}

export function ClientFormSheet({ open, onClose, client }: { open: boolean; onClose: () => void; client?: Client }) {
  const { addClient, updateClient, settings, today } = useData();
  const blank = (): FormState => ({
    name: '',
    whatsapp: '',
    amount: '',
    currency: 'GBP',
    freq_type: 'weekly',
    freq_value: '',
    first_due_date: today,
    notes: '',
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    emoji: '',
  });
  const [f, setF] = useState<FormState>(blank);
  const [phoneInitial, setPhoneInitial] = useState('');
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setPhoneInitial(client?.whatsapp ? checkPhone(client.whatsapp).display : '');
    setF(
      client
        ? {
            name: client.name,
            whatsapp: client.whatsapp ?? '',
            amount: client.amount.toFixed(2),
            currency: client.currency,
            freq_type: client.freq_type,
            freq_value: client.freq_value ? String(client.freq_value) : '',
            first_due_date: client.first_due_date,
            notes: client.notes ?? '',
            color: client.color,
            emoji: client.emoji,
          }
        : blank(),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, client]);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const err: typeof errors = {};
    const amount = parseAmount(f.amount);
    const fv = Number(f.freq_value);
    if (!f.name.trim()) err.name = 'Digite o nome do cliente.';
    if (!f.amount || !Number.isFinite(amount) || amount <= 0) err.amount = 'Digite um valor maior que zero.';
    if (f.freq_type === 'every_x_days' && (!Number.isInteger(fv) || fv < 1 || fv > 365)) err.freq_value = 'Digite de 1 a 365 dias.';
    if (f.freq_type === 'monthly_day' && (!Number.isInteger(fv) || fv < 1 || fv > 31)) err.freq_value = 'Digite um dia de 1 a 31.';
    if (!f.first_due_date) err.first_due_date = 'Escolha a data.';
    if (f.whatsapp && !isUsable(checkPhone(f.whatsapp))) err.whatsapp = 'Confira o número de WhatsApp.';
    if (Object.keys(err).length) {
      setErrors(err);
      const ids: Partial<Record<keyof FormState, string>> = { name: 'name', amount: 'amount', first_due_date: 'first', whatsapp: 'wa' };
      const firstKey = (Object.keys(err) as (keyof FormState)[])[0];
      const el = ids[firstKey] ? document.getElementById(ids[firstKey]!) : document.querySelector<HTMLElement>('[aria-label="Número de dias"],[aria-label="Dia do mês"]');
      el?.focus();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }

    const input: ClientInput = {
      name: f.name.trim(),
      whatsapp: f.whatsapp ? checkPhone(f.whatsapp).value : null,
      amount: Math.round(amount * 100) / 100,
      currency: 'GBP',
      freq_type: f.freq_type,
      freq_value: f.freq_type === 'every_x_days' || f.freq_type === 'monthly_day' ? fv : null,
      first_due_date: f.first_due_date,
      notes: f.notes.trim() || null,
      color: f.color,
      emoji: f.emoji,
      auto_remind_client: client?.auto_remind_client ?? false,
    };
    if (client) updateClient(client.id, input);
    else addClient(input);
    onClose();
  }

  const Err = ({ k }: { k: keyof FormState }) => (errors[k] ? <p className="mt-1.5 text-sm text-bad">{errors[k]}</p> : null);

  return (
    <Sheet open={open} onClose={onClose} title={client ? 'Editar cliente' : 'Novo cliente'}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="flex items-center gap-3">
          <Avatar name={f.name} color={f.color} size={52} />
          <div className="flex-1">
            <label className="label" htmlFor="name">Nome</label>
            <input id="name" className="input" placeholder="Maria Oliveira" value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} />
          </div>
        </div>
        <Err k="name" />

        <div>
          <label className="label" htmlFor="amount">Valor a receber</label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted-fg">£</span>
            <input id="amount" inputMode="decimal" className="input pl-8" placeholder="150.00" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.,]/g, ''))} />
          </div>
          <Err k="amount" />
        </div>

        <div>
          <span className="label">Frequência</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FREQS.map(({ value, label, icon: Icon }) => (
              <button
                type="button"
                key={value}
                onClick={() => set('freq_type', value)}
                className={`flex flex-col items-center gap-1 rounded-2xl p-3 text-sm font-bold ring-2 transition active:scale-95 ${
                  f.freq_type === value ? 'bg-accent text-primary ring-primary' : 'bg-accent text-muted-fg ring-transparent'
                }`}
              >
                <Icon size={22} /> {label}
              </button>
            ))}
          </div>
          {(f.freq_type === 'every_x_days' || f.freq_type === 'monthly_day') && (
            <div className="mt-3 flex items-center gap-2 text-sm font-semibold">
              {f.freq_type === 'every_x_days' ? 'A cada' : 'Todo dia'}
              <input inputMode="numeric" className="input w-20 text-center" value={f.freq_value} onChange={(e) => set('freq_value', e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={f.freq_type === 'every_x_days' ? '3' : '10'} aria-label={f.freq_type === 'every_x_days' ? 'Número de dias' : 'Dia do mês'} />
              {f.freq_type === 'every_x_days' ? 'dias' : 'do mês'}
            </div>
          )}
          <Err k="freq_value" />
          {f.freq_type === 'monthly_day' && Number(f.freq_value) > 28 && (
            <p className="mt-1.5 text-xs text-muted-fg">Nos meses sem esse dia, cai no último dia do mês.</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="first">{client ? 'Data do recebimento' : 'Primeiro recebimento'}</label>
            <input id="first" type="date" className="input" value={f.first_due_date} onChange={(e) => set('first_due_date', e.target.value)} />
            <Err k="first_due_date" />
          </div>
        </div>

        <div>
          <PhoneField
            id="wa"
            label={<>WhatsApp <span className="font-normal text-muted-fg">(opcional)</span></>}
            initial={phoneInitial}
            onValid={() => undefined}
            onRaw={(raw) => set('whatsapp', raw)}
            showTest={false}
          />
          <Err k="whatsapp" />
        </div>

        <div>
          <span className="label">Cor</span>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button type="button" key={c} onClick={() => set('color', c)} className={`h-8 w-8 rounded-full transition ${f.color === c ? 'scale-110 ring-4 ring-offset-2 ring-offset-card' : ''}`} style={{ background: c, ['--tw-ring-color' as string]: `${c}66` }} aria-label={`Cor ${c}`} />
            ))}
          </div>
        </div>

        <div>
          <label className="label" htmlFor="notes">Observação <span className="font-normal text-muted-fg">(opcional)</span></label>
          <textarea id="notes" rows={2} className="input resize-none" placeholder="Paga no Pix, prefere lembrete de manhã" value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={300} />
        </div>

        <button type="submit" className="btn-primary w-full py-4 text-base">{client ? 'Salvar alterações' : 'Cadastrar cliente'}</button>
      </form>
    </Sheet>
  );
}

/** Aceita "150.50", "1,500.50" e também "150,50". */
export function parseAmount(raw: string): number {
  const t = raw.trim();
  if (!t) return NaN;
  if (/^\d+,\d{1,2}$/.test(t)) return Number(t.replace(',', '.'));
  return Number(t.replace(/,/g, ''));
}
