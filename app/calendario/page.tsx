'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useData } from '@/lib/data';
import { lastRow } from '@/lib/catchup';
import { personVars } from '@/lib/colors';
import { bucketOf, capitalize, daysInMonth, dateLong, effectiveDate, money, nextDueDate, occurrencesBetween } from '@/lib/schedule';
import type { Client } from '@/lib/types';
import { Avatar } from '@/components/ui';

type Kind = 'received' | 'late' | 'today' | 'upcoming';
interface Entry {
  client: Client;
  amount: number;
  currency: Client['currency'];
  kind: Kind;
}
const KIND_LABEL: Record<Kind, { text: string; cls: string }> = {
  received: { text: 'Recebido', cls: 'bg-ok-soft text-ok' },
  late: { text: 'Atrasado', cls: 'bg-bad-soft text-bad' },
  today: { text: 'Hoje', cls: 'bg-warn-soft text-warn' },
  upcoming: { text: 'Previsto', cls: 'bg-accent text-primary' },
};
const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export default function CalendarPage() {
  const { payments, clientById, clients, today, ready } = useData();
  const [ym, setYm] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState<string>(today);

  const [y, m] = ym.split('-').map(Number);
  const first = `${ym}-01`;
  const last = `${ym}-${String(daysInMonth(y, m)).padStart(2, '0')}`;

  const byDay = useMemo(() => {
    const map = new Map<string, Entry[]>();
    const add = (d: string, e: Entry) => map.set(d, [...(map.get(d) ?? []), e]);
    for (const p of payments) {
      const c = clientById.get(p.client_id);
      if (!c) continue;
      if (p.status === 'received') {
        if (p.due_date >= first && p.due_date <= last) add(p.due_date, { client: c, amount: p.amount, currency: p.currency, kind: 'received' });
        continue;
      }
      if (c.status !== 'active') continue;
      const eff = effectiveDate(p);
      const b = bucketOf(p, today);
      if (eff >= first && eff <= last) add(eff, { client: c, amount: p.amount, currency: p.currency, kind: b === 'late' ? 'late' : b === 'today' ? 'today' : 'upcoming' });
    }
    // próximas datas previstas pela frequência, a partir do último vencimento lançado
    const start = first > today ? first : today;
    for (const c of clients) {
      const row = c.status === 'active' ? lastRow(payments.filter((p) => p.client_id === c.id)) : undefined;
      if (!row) continue;
      for (const d of occurrencesBetween(c, nextDueDate(row.due_date, c), start, last)) {
        add(d, { client: c, amount: c.amount, currency: c.currency, kind: d === today ? 'today' : 'upcoming' });
      }
    }
    return map;
  }, [payments, clients, clientById, first, last, today]);

  if (!ready) return null;

  const offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const cells: (string | null)[] = [...Array(offset).fill(null)];
  for (let d = 1; d <= daysInMonth(y, m); d++) cells.push(`${ym}-${String(d).padStart(2, '0')}`);
  const monthName = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setYm(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };
  const dayEntries = byDay.get(selected) ?? [];

  return (
    <div>
      <h1 className="mb-5 text-3xl font-bold">Calendário</h1>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="card p-4 lg:p-6">
          <div className="mb-4 flex items-center justify-between">
            <button className="rounded-xl p-2 hover:bg-accent" onClick={() => shift(-1)} aria-label="Mês anterior"><ChevronLeft /></button>
            <p className="text-lg font-bold">{capitalize(monthName)}</p>
            <button className="rounded-xl p-2 hover:bg-accent" onClick={() => shift(1)} aria-label="Próximo mês"><ChevronRight /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-muted-fg">
            {WEEK.map((w, i) => <div key={i} className="py-1">{w}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const es = byDay.get(d) ?? [];
              const late = es.some((e) => e.kind === 'late');
              const isSel = d === selected;
              const isToday = d === today;
              return (
                <button
                  key={d}
                  onClick={() => setSelected(d)}
                  className={`flex aspect-square flex-col items-center justify-start rounded-2xl pt-1.5 text-sm font-semibold transition sm:pt-2 ${
                    isSel ? 'bg-primary text-onstatus' : isToday ? 'bg-accent text-primary' : 'hover:bg-accent'
                  } ${late && !isSel ? 'ring-2 ring-bad/40' : ''}`}
                >
                  {Number(d.slice(8))}
                  <span className="mt-1 flex flex-wrap justify-center gap-0.5 px-1">
                    {es.slice(0, 4).map((e, j) => (
                      <span key={j} className={`h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2 ${isSel ? 'bg-onstatus' : 'person-dot'}`} style={{ ...personVars(e.client.color), opacity: e.kind === 'received' ? 0.45 : 1 }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="mb-3 font-bold">{capitalize(dateLong(selected))}</p>
          {dayEntries.length === 0 ? (
            <p className="card p-5 text-sm text-muted-fg">{clients.length ? 'Nenhum recebimento neste dia.' : 'Cadastre clientes para ver o calendário.'}</p>
          ) : (
            <div className="space-y-2">
              {dayEntries.map((e, i) => (
                <div key={i} className="card flex items-center gap-3 p-3">
                  <Avatar name={e.client.name} color={e.client.color} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{e.client.name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${KIND_LABEL[e.kind].cls}`}>{KIND_LABEL[e.kind].text}</span>
                  </div>
                  <p className="font-extrabold tabular-nums">{money(e.amount, e.currency)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
