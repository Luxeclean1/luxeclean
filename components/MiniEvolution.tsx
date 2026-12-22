'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useData } from '@/lib/data';
import { evolution, shiftMonth, type Trend } from '@/lib/evolution';
import { receivedMonth } from '@/lib/summary';
import { money, todayIn } from '@/lib/schedule';
import { HASH_ROUTER } from '@/lib/route';

const TREND: Record<Trend, { label: string; icon: typeof TrendingUp; cls: string }> = {
  up: { label: 'Crescendo', icon: TrendingUp, cls: 'bg-ok-soft text-ok' },
  flat: { label: 'Estável', icon: Minus, cls: 'bg-accent text-muted-fg' },
  down: { label: 'Caindo', icon: TrendingDown, cls: 'bg-bad-soft text-bad' },
  new: { label: 'Começando', icon: Sparkles, cls: 'bg-accent text-primary' },
};

function shortMonth(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '');
}

/** Olhada rápida na evolução mês a mês. O card inteiro leva para a aba Evolução. */
export function MiniEvolution() {
  const { clients, payments, today, settings } = useData();
  const cur = settings.default_currency;
  const tz = settings.timezone;
  const ev = useMemo(() => evolution(clients, payments, today, tz, 6), [clients, payments, today, tz]);

  // este mês x mês passado até o mesmo dia (não compara meio mês com um mês inteiro)
  const { now, before } = useMemo(() => {
    const thisM = today.slice(0, 7);
    const prevM = shiftMonth(thisM, -1);
    const day = today.slice(8, 10);
    let now = 0;
    let before = 0;
    for (const p of payments) {
      if (p.status !== 'received' || !p.received_at) continue;
      const m = receivedMonth(p, tz);
      if (m === thisM) now += p.amount;
      else if (m === prevM && todayIn(tz, new Date(p.received_at)).slice(8, 10) <= day) before += p.amount;
    }
    return { now: Math.round(now * 100) / 100, before: Math.round(before * 100) / 100 };
  }, [payments, today, tz]);
  const change = before > 0 ? Math.round(((now - before) / before) * 100) : null;

  const t = TREND[ev.trend];
  const TIcon = t.icon;
  const max = Math.max(...ev.months.map((m) => m.received + m.expected), 1);
  const href = HASH_ROUTER ? '#evolucao' : '/evolucao';
  const Tag = HASH_ROUTER ? 'a' : Link;

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.1 } }} whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }} className="mb-5">
      <Tag href={href} aria-label="Ver a evolução da empresa" className="card group flex items-center gap-4 p-4 sm:gap-6 sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-fg">Evolução</span>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${t.cls}`}>
              <TIcon size={13} strokeWidth={2.6} />
              {t.label}
              {ev.growth !== null && ev.trend !== 'flat' && <span>{ev.growth > 0 ? '+' : ''}{ev.growth}%</span>}
            </span>
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold tabular-nums sm:text-3xl">{money(now, cur)}</p>
          <p className="flex flex-wrap items-center gap-1 text-xs text-muted-fg">
            <span>este mês</span>
            {change !== null ? (
              <span className={`inline-flex items-center font-bold ${change >= 0 ? 'text-ok' : 'text-bad'}`}>
                {change >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {change > 0 ? '+' : ''}{change}%
              </span>
            ) : null}
            {change !== null && <span>vs {shortMonth(shiftMonth(today.slice(0, 7), -1))} até dia {Number(today.slice(8, 10))}</span>}
          </p>
        </div>

        <div className="flex shrink-0 items-end gap-1 sm:gap-1.5" aria-hidden>
          {ev.months.map((m, i) => {
            const isNow = m.month === ev.current.month;
            const hR = (m.received / max) * 100;
            const hE = (m.expected / max) * 100;
            return (
              <div key={m.month} className="flex w-4 flex-col items-center sm:w-5">
                <div className="flex h-14 w-full flex-col justify-end sm:h-16">
                  {hE > 0 && (
                    <motion.div className="w-full rounded-t-[4px] border border-dashed border-primary/60 bg-primary/10" initial={{ height: 0 }} animate={{ height: `${hE}%` }} transition={{ delay: 0.15 + i * 0.05, duration: 0.45 }} />
                  )}
                  <motion.div
                    className={`w-full ${hE > 0 ? '' : 'rounded-t-[4px]'} rounded-b-[2px] ${isNow ? 'bg-primary' : 'bg-primary/30 group-hover:bg-primary/45'}`}
                    initial={{ height: 0 }}
                    animate={{ height: `${Math.max(hR, m.received ? 4 : 2)}%` }}
                    transition={{ delay: 0.15 + i * 0.05, duration: 0.45, ease: 'easeOut' }}
                  />
                </div>
                <span className={`mt-1 text-[9px] font-semibold capitalize ${isNow ? 'text-fg' : 'text-muted-fg'}`}>{shortMonth(m.month).slice(0, 3)}</span>
              </div>
            );
          })}
        </div>
        <ChevronRight size={18} className="hidden shrink-0 text-muted-fg transition-transform group-hover:translate-x-0.5 sm:block" />
      </Tag>
    </motion.div>
  );
}
