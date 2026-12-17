'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, History, TrendingDown, TrendingUp, X } from 'lucide-react';
import { useData } from '@/lib/data';
import { capitalize, dateBR, money, todayIn } from '@/lib/schedule';
import { receivedMonth } from '@/lib/summary';
import type { Payment } from '@/lib/types';
import { Avatar, EmptyState } from '@/components/ui';

const WINDOW = 6;

function shiftMonth(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(ym: string, style: 'short' | 'long'): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return style === 'short'
    ? d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '')
    : capitalize(d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
}
const sum = (ps: Payment[]) => Math.round(ps.reduce((a, p) => a + p.amount, 0) * 100) / 100;

export default function HistoryPage() {
  const { payments, clients, clientById, today, settings, ready } = useData();
  const thisMonth = today.slice(0, 7);
  const [selected, setSelected] = useState(thisMonth);
  const [end, setEnd] = useState(thisMonth);
  const [clientId, setClientId] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [openList, setOpenList] = useState(false);
  const cur = settings.default_currency;

  // pagamentos recebidos, agrupados por mês (no fuso configurado)
  const byMonth = useMemo(() => {
    const map = new Map<string, Payment[]>();
    for (const p of payments) {
      if (p.status !== 'received' || (clientId && p.client_id !== clientId)) continue;
      const m = receivedMonth(p, settings.timezone);
      if (m) map.set(m, [...(map.get(m) ?? []), p]);
    }
    return map;
  }, [payments, clientId, settings.timezone]);

  const months = Array.from({ length: WINDOW }, (_, i) => shiftMonth(end, i - WINDOW + 1));
  const totals = months.map((m) => sum(byMonth.get(m) ?? []));
  const max = Math.max(...totals, 1);

  const monthPays = byMonth.get(selected) ?? [];
  const total = sum(monthPays);
  // mês em andamento: compara com o mês anterior até o mesmo dia, para não comparar meio mês com um mês inteiro
  const prevMonth = shiftMonth(selected, -1);
  const partial = selected === thisMonth;
  const dayLimit = today.slice(8, 10);
  const prev = sum(
    (byMonth.get(prevMonth) ?? []).filter(
      (p) => !partial || !p.received_at || todayIn(settings.timezone, new Date(p.received_at)).slice(8, 10) <= dayLimit,
    ),
  );
  const change = prev > 0 ? Math.round(((total - prev) / prev) * 100) : null;
  const dayOf = (p: Payment) => Number((p.received_at ? todayIn(settings.timezone, new Date(p.received_at)) : p.due_date).slice(8, 10));
  const q1 = sum(monthPays.filter((p) => dayOf(p) <= 15));
  const q2 = sum(monthPays.filter((p) => dayOf(p) > 15));
  // semanas do mês: 1–7, 8–14, 15–21, 22–28, 29 ao fim
  const [selY, selM] = selected.split('-').map(Number);
  const lastDay = new Date(Date.UTC(selY, selM, 0)).getUTCDate();
  const weeks = [1, 8, 15, 22, 29]
    .filter((start) => start <= lastDay)
    .map((start, i) => {
      const end = Math.min(start + 6, lastDay);
      const ps = monthPays.filter((p) => dayOf(p) >= start && dayOf(p) <= (i === 4 ? lastDay : end));
      return { label: `Semana ${i + 1}`, range: `${start}–${i === 4 ? lastDay : end}`, v: sum(ps), n: ps.length, start, end: i === 4 ? lastDay : end };
    });
  const weekMax = Math.max(...weeks.map((w) => w.v), 1);
  // quem pagou em cada dia do mês (para abrir a semana)
  const byDay = new Map<number, { id: string; name: string; color: string; amount: number }[]>();
  for (const p of monthPays) {
    const c = clientById.get(p.client_id);
    if (!c) continue;
    const d = dayOf(p);
    byDay.set(d, [...(byDay.get(d) ?? []), { id: p.id, name: c.name, color: c.color, amount: p.amount }]);
  }
  const todayDay = selected === thisMonth ? Number(today.slice(8, 10)) : null;
  const showClients = openList;
  const setShowClients = setOpenList;

  // dentro do mês: um card por cliente, do maior para o menor
  const groups = useMemo(() => {
    const map = new Map<string, Payment[]>();
    for (const p of monthPays) map.set(p.client_id, [...(map.get(p.client_id) ?? []), p]);
    return [...map.entries()]
      .map(([id, ps]) => ({ id, ps: ps.sort((a, b) => b.due_date.localeCompare(a.due_date)), total: sum(ps) }))
      .sort((a, b) => b.total - a.total);
  }, [monthPays]);

  const payingClients = useMemo(() => {
    const ids = new Set(payments.filter((p) => p.status === 'received').map((p) => p.client_id));
    return clients.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }, [payments, clients]);

  if (!ready) return null;

  const pick = (m: string) => {
    setSelected(m);
    setOpen(null);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-3xl font-bold">Histórico</h1>

      {/* filtro por cliente: um botão que abre a lista */}
      {payingClients.length > 0 && (
        <ClientPicker clients={payingClients} value={clientId} onChange={(id) => { setClientId(id); setOpen(null); }} />
      )}

      {/* gráfico dos meses: toque na barra para abrir o mês */}
      <div className="card mb-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-muted-fg">{monthLabel(selected, 'long')}</p>
            <motion.p key={`${selected}-${clientId}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="font-display text-3xl font-bold tabular-nums">
              {money(total, cur)}
            </motion.p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-fg">
              <span>
                {monthPays.length} {monthPays.length === 1 ? 'pagamento' : 'pagamentos'}
                {partial && ' até hoje'}
              </span>
              {change !== null && (
                <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${change >= 0 ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
                  {change >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                  {change >= 0 ? '+' : ''}{change}% vs {monthLabel(prevMonth, 'short')}{partial && ` até dia ${Number(dayLimit)}`}
                </span>
              )}
            </div>
          </div>
          <div className="flex gap-1">
            <button className="rounded-xl p-2 hover:bg-accent" onClick={() => setEnd(shiftMonth(end, -1))} aria-label="Meses anteriores"><ChevronLeft size={20} /></button>
            <button className="rounded-xl p-2 hover:bg-accent disabled:opacity-30" disabled={end >= thisMonth} onClick={() => setEnd(shiftMonth(end, 1))} aria-label="Meses seguintes"><ChevronRight size={20} /></button>
          </div>
        </div>

        <div className="mt-5 grid h-40 grid-cols-6 items-end gap-2 sm:gap-4">
          {months.map((m, i) => {
            const isSel = m === selected;
            const h = Math.max(4, (totals[i] / max) * 100);
            return (
              <button key={m} onClick={() => pick(m)} className="group flex h-full flex-col items-center justify-end gap-1.5" aria-label={`${monthLabel(m, 'long')}: ${money(totals[i], cur)}`} aria-pressed={isSel}>
                <span className={`text-[11px] font-bold tabular-nums transition ${isSel ? 'text-fg' : 'text-muted-fg opacity-0 group-hover:opacity-100'}`}>
                  {totals[i] > 0 ? money(totals[i], cur).replace('.00', '') : ''}
                </span>
                <motion.span
                  className={`w-full rounded-xl ${isSel ? 'bg-hl' : 'bg-primary/25 group-hover:bg-primary/45'}`}
                  initial={false}
                  animate={{ height: `${h}%` }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                />
                <span className={`text-xs font-bold ${isSel ? 'text-fg' : 'text-muted-fg'}`}>{monthLabel(m, 'short')}</span>
              </button>
            );
          })}
        </div>

        {/* quinzenas: 1 a 15 e 16 ao fim do mês */}
        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
          {[
            { label: '1ª quinzena', sub: 'dias 1 a 15', v: q1 },
            { label: '2ª quinzena', sub: 'dia 16 em diante', v: q2 },
          ].map((q, i) => (
            <div key={q.label}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-xs font-bold text-muted-fg">{q.label}</p>
                <p className="font-display text-base font-bold tabular-nums">{money(q.v, cur)}</p>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                <motion.div
                  key={`${selected}-${clientId}-${i}`}
                  className={`h-full rounded-full ${i === 0 ? 'bg-primary' : 'bg-hl'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${total ? (q.v / total) * 100 : 0}%` }}
                  transition={{ type: 'spring', stiffness: 160, damping: 24, delay: 0.1 * i }}
                />
              </div>
              <p className="mt-1 text-[11px] text-muted-fg">{q.sub}</p>
            </div>
          ))}
        </div>

        {/* semanas: uma linha só, dividida de 7 em 7 dias; toque num trecho para ver a semana */}
        <WeekLine weeks={weeks} max={weekMax} todayDay={todayDay} cur={cur} k={`${selected}-${clientId}`} byDay={byDay} ym={selected} />
      </div>

      {/* clientes do mês: um botão que abre a lista */}
      {groups.length === 0 ? (
        <EmptyState icon={<History size={36} />} title="Nenhum pagamento neste mês" text="Toque em outro mês no gráfico." />
      ) : (
        <div>
          <motion.button
            onClick={() => setShowClients((v) => !v)}
            whileTap={{ scale: 0.98 }}
            aria-expanded={showClients}
            className="card mb-2.5 flex w-full items-center gap-3 p-4 text-left transition hover:shadow-glow"
          >
            <div className="flex -space-x-1.5">
              {groups.slice(0, 6).map(({ id }, k) => {
                const c = clientById.get(id);
                return c ? <motion.span key={id} className="h-5 w-5 rounded-full ring-2 ring-card" style={{ background: c.color }} initial={{ scale: 0 }} animate={{ scale: 1, transition: { delay: k * 0.04 } }} /> : null;
              })}
            </div>
            <span className="flex-1 font-bold">
              {groups.length} {groups.length === 1 ? 'cliente pagou' : 'clientes pagaram'}
              <span className="ml-1 font-normal text-muted-fg">neste mês</span>
            </span>
            <motion.span animate={{ rotate: showClients ? 180 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }} className="text-muted-fg">
              <ChevronDown size={20} />
            </motion.span>
          </motion.button>
          <AnimatePresence initial={false}>
          {showClients && (
          <motion.div
            key={`list-${selected}-${clientId}`}
            className="space-y-2.5"
            initial="hidden"
            animate="show"
            exit="hidden"
            variants={{ hidden: { opacity: 0, height: 0 }, show: { opacity: 1, height: 'auto', transition: { staggerChildren: 0.05 } } }}
          >
          {groups.map(({ id, ps, total: t }) => {
            const c = clientById.get(id);
            if (!c) return null;
            const isOpen = open === id;
            const share = total ? Math.round((t / total) * 100) : 0;
            return (
              <motion.div layout key={`${selected}-${id}`} variants={{ hidden: { opacity: 0, y: 12, scale: 0.98 }, show: { opacity: 1, y: 0, scale: 1 } }} className="card overflow-hidden">
                <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen}>
                  <Avatar name={c.name} color={c.color} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="truncate font-bold">{c.name}</p>
                      <p className="font-display font-bold tabular-nums text-ok">{money(t, cur)}</p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <motion.div className="h-full rounded-full" style={{ background: c.color }} initial={{ width: 0 }} animate={{ width: `${share}%` }} transition={{ duration: 0.5 }} />
                      </div>
                      <span className="w-24 text-right text-xs text-muted-fg">{ps.length}× · {share}%</span>
                    </div>
                  </div>
                  <ChevronDown size={18} className={`shrink-0 text-muted-fg transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                      <div className="flex flex-wrap gap-2 border-t border-line px-4 py-3">
                        {ps.map((p) => {
                          const rec = p.received_at ? todayIn(settings.timezone, new Date(p.received_at)) : p.due_date;
                          const late = rec > p.due_date;
                          return (
                            <span key={p.id} title={`Vencimento ${dateBR(p.due_date)} · recebido ${dateBR(rec)}`} className={`rounded-xl px-3 py-1.5 text-xs font-bold ${late ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok'}`}>
                              {dateBR(p.due_date)} · {money(p.amount, p.currency)}
                              {late && ` · pago ${dateBR(rec)}`}
                            </span>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
          </motion.div>
          )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition active:scale-95 ${active ? 'bg-primary text-primary-fg shadow-glow' : 'bg-card text-fg ring-1 ring-line hover:bg-accent'}`}
    >
      {children}
    </button>
  );
}

/** Primeiro nome; com "Dona" ou "Seu", mantém o nome seguinte (ex.: "Dona Lúcia"). */
function shortName(name: string): string {
  const parts = name.trim().split(/\s+/);
  return /^(dona|seu|sr\.?|sra\.?)$/i.test(parts[0]) && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];
}

/** Botão "Todos os clientes ▾" que abre uma lista animada com rolagem e busca. */
function ClientPicker({ clients, value, onChange }: { clients: { id: string; name: string; color: string }[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const current = clients.find((c) => c.id === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  const norm = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const list = [{ id: '', name: 'Todos os clientes', color: '' }, ...clients].filter((c) => !q || !c.id || norm(c.name).includes(norm(q)));

  return (
    <div ref={box} className="relative z-20 mb-4">
      <motion.button
        onClick={() => setOpen((v) => !v)}
        whileTap={{ scale: 0.97 }}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex items-center gap-2.5 rounded-full bg-card py-2 pl-3 pr-4 text-sm font-bold shadow-soft ring-1 ring-line transition hover:ring-primary/40"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={value || 'all'}
            initial={{ scale: 0, rotate: -90 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0 }}
            className="h-3 w-3 rounded-full"
            style={{ background: current?.color ?? 'conic-gradient(#007834, #0465AF, #714CA6, #9B3B6E, #905300, #007A7C, #007834)' }}
          />
        </AnimatePresence>
        {current?.name ?? 'Todos os clientes'}
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted-fg"><ChevronDown size={16} /></motion.span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 380, damping: 28 }}
            style={{ transformOrigin: 'top left' }}
            className="absolute left-0 top-full mt-2 w-72 overflow-hidden rounded-2xl bg-card shadow-2xl ring-1 ring-line"
            role="listbox"
          >
            {clients.length > 6 && (
              <div className="border-b border-line p-2">
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" aria-label="Buscar cliente" className="w-full rounded-xl bg-accent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-hl/40" />
              </div>
            )}
            <motion.ul
              className="max-h-72 overflow-y-auto p-1.5 [scrollbar-width:thin]"
              initial="hidden"
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.025 } } }}
            >
              {list.map((c) => {
                const sel = c.id === value;
                return (
                  <motion.li key={c.id || 'all'} variants={{ hidden: { opacity: 0, x: -8 }, show: { opacity: 1, x: 0 } }}>
                    <button
                      role="option"
                      aria-selected={sel}
                      onClick={() => { onChange(c.id); setOpen(false); }}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-bold transition hover:bg-accent ${sel ? 'bg-accent' : ''}`}
                    >
                      {c.id ? <Avatar name={c.name} color={c.color} size={28} /> : <span className="flex h-7 w-7 items-center justify-center rounded-[30%] bg-muted text-xs">∗</span>}
                      <span className="flex-1 truncate">{c.name}</span>
                      {sel && <motion.span layoutId="picker-check" className="h-2 w-2 rounded-full bg-hl" />}
                    </button>
                  </motion.li>
                );
              })}
              {list.length === 1 && q && <li className="px-3 py-3 text-sm text-muted-fg">Nenhum cliente com esse nome</li>}
            </motion.ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function WeekLine({ weeks, max, todayDay, cur, k, byDay, ym }: {
  weeks: { label: string; range: string; v: number; n: number; start: number; end: number }[];
  max: number; todayDay: number | null; cur: Parameters<typeof money>[1]; k: string;
  byDay: Map<number, { id: string; name: string; color: string; amount: number }[]>; ym: string;
}) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState<number | null>(null);
  useEffect(() => {
    setOpen(false);
    setDay(null);
  }, [k]);
  const nowIdx = todayDay === null ? -1 : weeks.findIndex((w) => todayDay >= w.start && todayDay <= w.end);
  const [sel, setSel] = useState(nowIdx >= 0 ? nowIdx : 0);
  useEffect(() => {
    setSel(nowIdx >= 0 ? nowIdx : 0);
  }, [k, nowIdx]);
  const w = weeks[sel] ?? weeks[0];
  return (
    <div className="mt-5 border-t border-line pt-4">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={`${k}-${sel}`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="text-xs font-bold">
            {w.label}
            <span className="ml-1.5 font-normal text-muted-fg">dias {w.range}</span>
            {sel === nowIdx && <span className="ml-1.5 text-hl">· agora</span>}
          </motion.p>
        </AnimatePresence>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p key={`${k}-${sel}-v`} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="font-display text-sm font-bold tabular-nums">
            {money(w.v, cur)}
            <span className="ml-1.5 font-sans text-[11px] font-normal text-muted-fg">{w.n}×</span>
          </motion.p>
        </AnimatePresence>
      </div>
      <div className="flex gap-1">
        {weeks.map((x, i) => {
          const future = todayDay !== null && todayDay < x.start;
          const active = i === sel;
          return (
            <button
              key={x.label}
              onClick={() => {
                if (sel === i) setOpen((v) => !v);
                else { setSel(i); setOpen(true); }
                setDay(null);
              }}
              onMouseEnter={() => !open && setSel(i)}
              aria-label={`${x.label}, dias ${x.range}: ${money(x.v, cur)}`}
              aria-pressed={active}
              className="group relative flex-1 py-2"
              style={{ flexGrow: x.end - x.start + 1 }}
            >
              <span className={`block h-1.5 overflow-hidden rounded-full bg-muted transition-all group-hover:h-2.5 ${active ? 'h-2.5' : ''} ${future ? 'opacity-40' : ''}`}>
                <motion.span
                  key={`${k}-${i}`}
                  className={`block h-full rounded-full ${i === nowIdx ? 'bg-hl' : 'bg-primary'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${(x.v / max) * 100}%`, opacity: active ? 1 : 0.55 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 24, delay: 0.05 * i }}
                />
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex gap-1 text-[10px] font-bold text-muted-fg">
        {weeks.map((x, i) => (
          <span key={x.label} className={`text-center ${i === sel ? 'text-fg' : ''}`} style={{ flex: `${x.end - x.start + 1} 1 0%` }}>S{i + 1}</span>
        ))}
      </div>
      {!open && <p className="mt-2 text-center text-[11px] text-muted-fg">Toque numa semana para ver os dias</p>}

      {/* dias da semana escolhida */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key={`days-${sel}`} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="overflow-hidden">
            <DaysOfWeek w={w} byDay={byDay} todayDay={todayDay} ym={ym} cur={cur} day={day} setDay={setDay} onClose={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DaysOfWeek({ w, byDay, todayDay, ym, cur, day, setDay, onClose }: {
  w: { start: number; end: number; label: string };
  byDay: Map<number, { id: string; name: string; color: string; amount: number }[]>;
  todayDay: number | null; ym: string; cur: Parameters<typeof money>[1];
  day: number | null; setDay: (d: number | null) => void; onClose: () => void;
}) {
  const [y, m] = ym.split('-').map(Number);
  const days = Array.from({ length: w.end - w.start + 1 }, (_, i) => w.start + i).map((d) => {
    const items = byDay.get(d) ?? [];
    return { d, items, v: Math.round(items.reduce((a, x) => a + x.amount, 0) * 100) / 100, wd: new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '').slice(0, 3) };
  });
  const max = Math.max(...days.map((x) => x.v), 1);
  const chosen = days.find((x) => x.d === day);
  return (
    <div className="mt-4 rounded-2xl bg-accent p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-bold">{w.label} · dia {w.start} ao {w.end}</p>
        <button onClick={onClose} className="rounded-full p-1 text-muted-fg transition hover:bg-card hover:text-fg" aria-label="Fechar semana"><X size={16} /></button>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
        {days.map((x, i) => {
          const future = todayDay !== null && x.d > todayDay;
          const isToday = todayDay === x.d;
          const active = day === x.d;
          return (
            <motion.button
              key={x.d}
              onClick={() => setDay(active ? null : x.d)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: future ? 0.4 : 1, y: 0, transition: { delay: i * 0.04 } }}
              whileTap={{ scale: 0.92 }}
              aria-pressed={active}
              aria-label={`Dia ${x.d}: ${money(x.v, cur)}`}
              className={`flex flex-col items-center rounded-xl px-0.5 pb-1.5 pt-2 transition ${active ? 'bg-card shadow-soft' : 'hover:bg-card/60'}`}
            >
              <span className="text-[10px] font-bold capitalize text-muted-fg">{x.wd}</span>
              <span className={`font-display text-sm font-bold ${isToday ? 'text-hl' : ''}`}>{x.d}</span>
              <span className="mt-1 flex h-10 w-2.5 items-end overflow-hidden rounded-full bg-muted">
                <motion.span className={`block w-full rounded-full ${isToday ? 'bg-hl' : 'bg-primary'}`} initial={{ height: 0 }} animate={{ height: `${x.v ? Math.max(12, (x.v / max) * 100) : 0}%` }} transition={{ type: 'spring', stiffness: 200, damping: 22, delay: 0.1 + i * 0.04 }} />
              </span>
              <span className="mt-1 text-[10px] font-bold tabular-nums text-muted-fg">{x.v ? `£${Math.round(x.v)}` : '—'}</span>
            </motion.button>
          );
        })}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {chosen && (
          <motion.div key={chosen.d} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3 border-t border-line pt-3">
            {chosen.items.length === 0 ? (
              <p className="text-xs text-muted-fg">Ninguém pagou no dia {chosen.d}.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {chosen.items.map((it, i) => (
                  <motion.span key={it.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1, transition: { delay: i * 0.03 } }} className="flex items-center gap-1.5 rounded-full bg-card py-1 pl-1 pr-2.5 text-xs font-bold">
                    <Avatar name={it.name} color={it.color} size={22} />
                    {it.name.split(' ')[0]}
                    <span className="tabular-nums text-muted-fg">{money(it.amount, cur)}</span>
                  </motion.span>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
