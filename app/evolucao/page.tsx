'use client';

import { AnimatePresence, animate, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Crown, Minus, Repeat, Sparkles, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { useData } from '@/lib/data';
import { evolution, shiftMonth, type MonthStat, type Trend } from '@/lib/evolution';
import { capitalize, money } from '@/lib/schedule';
import type { Currency } from '@/lib/types';

function monthLabel(ym: string, style: 'short' | 'long'): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return style === 'short'
    ? d.toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '')
    : capitalize(d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }));
}

function Count({ value, cur }: { value: number; cur: Currency }) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const c = animate(v, value, { duration: 0.6, ease: 'easeOut', onUpdate: setV });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <>{money(Math.round(v * 100) / 100, cur)}</>;
}

const TREND: Record<Trend, { label: string; icon: typeof TrendingUp; cls: string }> = {
  up: { label: 'Crescendo', icon: TrendingUp, cls: 'bg-ok-soft text-ok' },
  flat: { label: 'Estável', icon: Minus, cls: 'bg-white/15 text-primary-fg' },
  down: { label: 'Caindo', icon: TrendingDown, cls: 'bg-bad-soft text-bad' },
  new: { label: 'Começando', icon: Sparkles, cls: 'bg-white/15 text-primary-fg' },
};

export default function EvolutionPage() {
  const { clients, payments, today, settings, ready } = useData();
  const cur = settings.default_currency;
  const [range, setRange] = useState<6 | 12>(6);
  const ev = useMemo(() => evolution(clients, payments, today, settings.timezone, 12), [clients, payments, today, settings.timezone]);
  const months = ev.months.slice(-range);
  const [selected, setSelected] = useState(today.slice(0, 7));
  const sel = ev.months.find((m) => m.month === selected) ?? ev.current;
  const prev = ev.months.find((m) => m.month === shiftMonth(sel.month, -1));

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-muted/50" />;

  const t = TREND[ev.trend];
  const TIcon = t.icon;
  const { planned, received } = ev.current;
  const pct = planned > 0 ? Math.min(100, (received / planned) * 100) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-10">
      <header className="mb-2">
        <h1 className="font-display text-4xl font-bold tracking-tight">Evolução</h1>
        <p className="mt-1 text-muted-fg">Quanto entra por mês e se a empresa está crescendo.</p>
      </header>

      {/* destaque: crescendo ou não */}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-2xl bg-primary p-6 text-primary-fg shadow-soft">
        <motion.div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-hl/25 blur-3xl" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 6, repeat: Infinity }} />
        <div className="relative">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ${t.cls}`}>
            <TIcon size={16} strokeWidth={2.6} />
            {t.label}
            {ev.growth !== null && ev.trend !== 'flat' && <span>{ev.growth > 0 ? '+' : ''}{ev.growth}%</span>}
          </span>
          <p className="mt-3 text-sm text-primary-fg/80">
            {ev.trend === 'new'
              ? 'Ainda não tem 6 meses de histórico para comparar. Com o tempo, aqui aparece se está crescendo.'
              : <>Média dos últimos 3 meses: <b className="text-primary-fg">{money(ev.recent3, cur)}</b> por mês. Nos 3 anteriores: {money(ev.previous3, cur)}.</>}
          </p>

          <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-fg/70">Este mês até agora</p>
              <p className="font-display text-4xl font-bold tabular-nums"><Count value={ev.current.received} cur={cur} /></p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary-fg/70">Previsto no mês</p>
              <p className="font-display text-xl font-bold tabular-nums"><Count value={planned} cur={cur} /></p>
            </div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
            <motion.div className="h-full rounded-full bg-hl" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} />
          </div>
          <VsPlan received={received} planned={planned} cur={cur} isCurrent dark />
        </div>
      </motion.section>

      {/* gráfico mês a mês */}
      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Mês a mês</h2>
          <div className="flex rounded-full bg-accent p-1 text-sm font-semibold">
            {([6, 12] as const).map((r) => (
              <button key={r} onClick={() => setRange(r)} className={`relative rounded-full px-3 py-1 ${range === r ? 'text-primary-fg' : 'text-muted-fg'}`}>
                {range === r && <motion.span layoutId="evo-range" className="absolute inset-0 rounded-full bg-primary" transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
                <span className="relative">{r} meses</span>
              </button>
            ))}
          </div>
        </div>

        <Chart months={months} selected={sel.month} onSelect={setSelected} cur={cur} current={ev.current.month} />

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-fg">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-primary" /> Recebido</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm border border-dashed border-primary bg-primary/15" /> Ainda a entrar</span>
          <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 rounded bg-hl" /> Média de 3 meses</span>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <MonthDetail key={sel.month} m={sel} prev={prev} cur={cur} isCurrent={sel.month === ev.current.month} />
        </AnimatePresence>
      </section>

      {/* números de apoio */}
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat icon={<Repeat size={18} />} label="Receita fixa por mês" value={money(ev.recurring, cur)} note={`O que os ${ev.activeClients} clientes ativos somam por mês`} />
        <Stat icon={<Crown size={18} />} label="Melhor mês" value={ev.best ? money(ev.best.received, cur) : '—'} note={ev.best ? monthLabel(ev.best.month, 'long') : 'Ainda sem meses fechados'} onClick={ev.best ? () => setSelected(ev.best!.month) : undefined} />
        <Stat icon={<Users size={18} />} label="Clientes ativos" value={String(ev.activeClients)} note={ev.current.newClients ? `+${ev.current.newClients} novo${ev.current.newClients > 1 ? 's' : ''} este mês` : 'Nenhum novo este mês'} />
      </section>
    </div>
  );
}

function Chart({ months, selected, onSelect, cur, current }: { months: MonthStat[]; selected: string; onSelect: (m: string) => void; cur: Currency; current: string }) {
  const max = Math.max(...months.map((m) => Math.max(m.received + m.expected, m.avg3 ?? 0)), 1);
  const n = months.length;
  const pts = months.map((m, i) => (m.avg3 === null ? null : `${((i + 0.5) / n) * 100},${100 - (m.avg3 / max) * 100}`)).filter(Boolean);
  return (
    <div className="relative pt-8">
      <div className="relative flex h-48 items-end gap-1.5 sm:gap-2.5">
        {months.map((m, i) => {
          const on = m.month === selected;
          const hRec = (m.received / max) * 100;
          const hExp = (m.expected / max) * 100;
          return (
            <button key={m.month} onClick={() => onSelect(m.month)} onMouseEnter={() => onSelect(m.month)} aria-label={`${monthLabel(m.month, 'long')}: ${money(m.received, cur)}`} className="group relative flex h-full flex-1 flex-col items-center justify-end">
              {on && (
                <motion.span layoutId="evo-tip" className="absolute z-10 whitespace-nowrap rounded-lg bg-fg px-2 py-0.5 text-[11px] font-bold text-bg" style={{ bottom: `calc(${hRec + hExp}% + 6px)` }}>
                  {money(m.received + m.expected, cur)}
                </motion.span>
              )}
              <motion.div
                className={`w-full rounded-t-md border border-dashed border-primary/60 bg-primary/10 ${hExp ? '' : 'hidden'}`}
                initial={{ height: 0 }}
                animate={{ height: `${hExp}%` }}
                transition={{ delay: i * 0.03, duration: 0.5 }}
              />
              <motion.div
                className={`w-full ${hExp ? '' : 'rounded-t-md'} rounded-b-sm transition-colors ${on ? 'bg-primary' : 'bg-primary/35 group-hover:bg-primary/60'}`}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(hRec, m.received ? 1.5 : 0)}%` }}
                transition={{ delay: i * 0.03, duration: 0.5, ease: 'easeOut' }}
              />
            </button>
          );
        })}
        {pts.length > 1 && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <motion.path d={`M${pts.join(' L')}`} fill="none" stroke="rgb(var(--hl))" strokeWidth={2.5} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.3 }} />
          </svg>
        )}
      </div>
      <div className="mt-2 flex gap-1.5 sm:gap-2.5">
        {months.map((m) => (
          <span key={m.month} className={`flex-1 text-center text-[11px] font-semibold capitalize ${m.month === selected ? 'text-fg' : 'text-muted-fg'}`}>
            {monthLabel(m.month, 'short')}
            {m.month === current && <span className="block text-[9px] font-bold uppercase text-hl">agora</span>}
          </span>
        ))}
      </div>
    </div>
  );
}

function MonthDetail({ m, prev, cur, isCurrent }: { m: MonthStat; prev?: MonthStat; cur: Currency; isCurrent: boolean }) {
  const value = m.received + m.expected;
  const base = prev?.received ?? 0;
  const change = base > 0 ? Math.round(((value - base) / base) * 100) : null;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="mt-5 rounded-2xl bg-accent p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-muted-fg">{monthLabel(m.month, 'long')}</p>
          <p className="font-display text-3xl font-bold tabular-nums">{money(m.received, cur)}</p>
          {isCurrent && m.expected > 0 && <p className="text-sm text-muted-fg">+ {money(m.expected, cur)} ainda a entrar este mês</p>}
        </div>
        {change !== null && (
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold ${change >= 0 ? 'bg-ok-soft text-ok' : 'bg-bad-soft text-bad'}`}>
            {change >= 0 ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
            {change > 0 ? '+' : ''}{change}% {isCurrent ? 'estimado ' : ''}vs {monthLabel(prev!.month, 'short')}
          </span>
        )}
      </div>
      <VsPlan received={m.received} planned={m.planned} cur={cur} isCurrent={isCurrent} />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label="Pagamentos" value={String(m.payments)} />
        <Mini label="Clientes que pagaram" value={String(m.payers)} />
        <Mini label="Valor médio" value={m.ticket ? money(m.ticket, cur) : '—'} />
        <Mini label="Clientes novos" value={String(m.newClients)} />
      </div>
    </motion.div>
  );
}

/** Recebido contra o previsto, em dinheiro e em porcentagem. */
function VsPlan({ received, planned, cur, isCurrent, dark }: { received: number; planned: number; cur: Currency; isCurrent: boolean; dark?: boolean }) {
  if (planned <= 0) return null;
  const diff = Math.round((received - planned) * 100) / 100;
  const pct = Math.round((diff / planned) * 100);
  const done = Math.floor((received / planned) * 100);
  const open = isCurrent && diff < 0; // o mês ainda não acabou: o que falta não é perda
  const label = diff > 0 ? 'A mais que o previsto' : diff === 0 ? 'Igual ao previsto' : open ? 'Falta para o previsto' : 'A menos que o previsto';
  const tone = dark ? 'bg-white/10' : 'bg-card';
  const color = dark ? '' : diff >= 0 ? 'text-ok' : open ? 'text-fg' : 'text-bad';
  return (
    <div className={`mt-4 flex items-center justify-between gap-3 rounded-2xl p-3 ${tone}`}>
      <div>
        <p className="text-xs opacity-75">{label}{!isCurrent && <> ({money(planned, cur)})</>}</p>
        <p className={`font-display text-xl font-bold tabular-nums ${color}`}>{diff > 0 ? '+' : ''}{money(Math.abs(diff), cur)}</p>
      </div>
      <p className={`text-right font-display text-2xl font-bold tabular-nums ${color}`}>
        {open ? `${done}%` : `${pct > 0 ? '+' : ''}${pct}%`}
        {open && <span className="block text-[11px] font-semibold opacity-75">já recebido</span>}
      </p>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-fg">{label}</p>
      <p className="font-display text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}

function Stat({ icon, label, value, note, onClick }: { icon: React.ReactNode; label: string; value: string; note: string; onClick?: () => void }) {
  const Tag = onClick ? motion.button : motion.div;
  return (
    <Tag onClick={onClick} whileHover={onClick ? { y: -2 } : undefined} whileTap={onClick ? { scale: 0.98 } : undefined} className="card p-4 text-left">
      <span className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-accent text-primary">{icon}</span>
      <p className="text-xs font-semibold text-muted-fg">{label}</p>
      <p className="font-display text-xl font-bold tabular-nums">{value}</p>
      <p className="mt-0.5 text-xs text-muted-fg">{note}</p>
    </Tag>
  );
}
