'use client';

import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowUpRight, CalendarClock, CalendarRange, CheckCircle2, Sun, Timer } from 'lucide-react';
import { useData } from '@/lib/data';
import { personVars } from '@/lib/colors';
import { addDays, capitalize, dateBR, dateLong, endOfMonth, money, monthKey, relativeLabel, todayIn } from '@/lib/schedule';
import { forecast, repeatLate, total, type Entry } from '@/lib/forecast';
import { receivedMonth } from '@/lib/summary';
import { HASH_ROUTER, navIntent } from '@/lib/route';
import { HashViews } from '@/components/HashViews';
import { Avatar } from '@/components/ui';
import { MiniEvolution } from '@/components/MiniEvolution';
import { InstallApp } from '@/components/InstallApp';
import type { Currency } from '@/lib/types';

export default function Page() {
  return HASH_ROUTER ? <HashViews today={<Overview />} /> : <Overview />;
}

const spring = { type: 'spring', stiffness: 300, damping: 26 } as const;
type Seg = 'late' | 'today' | 'd5' | 'week';

/** Link para outra tela; em "Pagamentos", já abre no filtro certo. */
function Go({ to, seg, className, children, label }: { to: 'pagamentos' | 'historico' | 'calendario'; seg?: Seg; className?: string; children: React.ReactNode; label: string }) {
  const href = HASH_ROUTER ? `#${to}` : `/${to}`;
  const props = { href, className, 'aria-label': label, onClick: () => { navIntent.segment = seg ?? null; } };
  return HASH_ROUTER ? <a {...props}>{children}</a> : <Link {...props}>{children}</Link>;
}

function Overview() {
  const { ready, clients, payments, today, settings } = useData();
  const cur = settings.default_currency;
  const monthEnd = endOfMonth(today);

  const all = useMemo(() => forecast(clients, payments, today, 45), [clients, payments, today]);
  const late = all.filter((e) => e.kind === 'late');
  const fut = all.filter((e) => e.kind !== 'late');
  const todayList = fut.filter((e) => e.date === today);
  const d5 = fut.filter((e) => e.date > today && e.date <= addDays(today, 5));
  const d7 = fut.filter((e) => e.date > today && e.date <= addDays(today, 7));
  const restMonth = fut.filter((e) => e.date > today && e.date <= monthEnd);
  const next30 = fut.filter((e) => e.date > today && e.date <= addDays(today, 30));
  const monthPending = fut.filter((e) => e.date <= monthEnd);

  // recebidos (no fuso configurado)
  const received = payments.filter((p) => p.status === 'received');
  const recMonth = received.filter((p) => receivedMonth(p, settings.timezone) === monthKey(today));
  const recToday = received.filter((p) => p.received_at && todayIn(settings.timezone, new Date(p.received_at)) === today);

  const next = fut.find((e) => e.date > today) ?? null;

  if (!ready) return <div className="h-96 animate-pulse rounded-3xl bg-muted" />;

  const toReceive = total(monthPending);
  const recMonthTotal = total(recMonth);
  const monthPlanned = recMonthTotal + toReceive + total(late);
  const pctReceived = monthPlanned ? Math.round((recMonthTotal / monthPlanned) * 100) : 0;

  const flow = [
    { key: 'late', label: 'Atrasado', value: total(late), cls: 'bg-bad', dot: 'bg-bad', to: 'pagamentos' as const, seg: 'late' as Seg },
    { key: 'today', label: 'Hoje', value: total(todayList), cls: 'bg-hl', dot: 'bg-hl', to: 'pagamentos' as const, seg: 'today' as Seg },
    { key: 'week', label: 'Próx. 7 dias', value: total(d7), cls: 'bg-primary', dot: 'bg-primary', to: 'pagamentos' as const, seg: 'week' as Seg },
    { key: 'rest', label: 'Resto do mês', value: total(restMonth), cls: 'bg-primary/30', dot: 'bg-primary/30', to: 'calendario' as const, seg: undefined },
  ];
  const flowTotal = flow.reduce((a, f) => a + f.value, 0) || 1;

  return (
    <div className="mx-auto max-w-5xl">
      <p className="text-sm font-semibold text-muted-fg">{capitalize(dateLong(today))}</p>
      <h1 className="mb-6 text-3xl font-bold">Resumo</h1>
      <InstallApp dismissible />

      {/* 1. o que entra HOJE */}
      <TodayHero list={todayList} recToday={total(recToday)} recTodayCount={recToday.length} lateTotal={total(late)} lateCount={late.length} repeat={repeatLate(late.map((e) => ({ client_id: e.client.id, name: e.client.name, amount: e.amount })))} cur={cur} />

      {/* 1b. olhada rápida na evolução mês a mês (leva para a aba Evolução) */}
      <MiniEvolution />

      {/* 2. um card só: o mês ou os próximos 30 dias, cada pedaço clicável */}
      <Outlook
        received={recMonthTotal}
        late={total(late)}
        lateN={late.length}
        todayV={total(todayList)}
        todayN={todayList.length}
        week={total(d7)}
        weekN={d7.length}
        rest={total(restMonth)}
        restN={restMonth.length}
        after7in30={total(next30.filter((e) => e.date > addDays(today, 7)))}
        after7in30N={next30.filter((e) => e.date > addDays(today, 7)).length}
        monthEnd={monthEnd}
        cur={cur}
      />

      {/* 3. quanto já entrou */}
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.25 } }}>
        <Received received={received} today={today} tz={settings.timezone} cur={cur} />
      </motion.div>
    </div>
  );
}

/** Barra única dividida em atraso / hoje / próximos 7 dias / resto do mês. Cada pedaço é clicável. */
function FlowBar({ flow, total: t, cur }: { flow: { key: string; label: string; value: number; cls: string; dot: string; to: 'pagamentos' | 'calendario'; seg?: Seg }[]; total: number; cur: Currency }) {
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div className="mt-5">
      <div className="flex h-4 gap-1 lg:h-5" onMouseLeave={() => setHover(null)}>
        {flow.filter((f) => f.value > 0).map((f, i) => (
          <div key={f.key} className="h-full" style={{ flex: `${Math.max(f.value / t, 0.03)} 1 0%` }} onMouseEnter={() => setHover(f.key)}>
            <Go to={f.to} seg={f.seg} label={`${f.label}: ${money(f.value, cur)}`} className="block h-full">
              <motion.span
                className={`block h-full rounded-full ${f.cls}`}
                initial={{ width: 0 }}
                animate={{ width: '100%', opacity: hover && hover !== f.key ? 0.35 : 1, scaleY: hover === f.key ? 1.35 : 1 }}
                transition={{ ...spring, delay: 0.1 + i * 0.08 }}
              />
            </Go>
          </div>
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        {flow.map((f) => (
          <Go key={f.key} to={f.to} seg={f.seg} label={`${f.label}: ${money(f.value, cur)}`} className={`group flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-accent ${hover && hover !== f.key ? 'opacity-50' : ''}`}>
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${f.dot}`} />
            <span className="min-w-0">
              <span className="block truncate text-xs font-bold text-muted-fg">{f.label}</span>
              <span className="block font-display text-sm font-bold tabular-nums">{money(f.value, cur)}</span>
            </span>
          </Go>
        ))}
      </div>
    </div>
  );
}

const TONES = {
  bad: { box: 'bg-bad text-onstatus', icon: 'bg-white/20', sub: 'opacity-85' },
  hl: { box: 'bg-hl text-hl-fg', icon: 'bg-white/20', sub: 'opacity-90' },
  primary: { box: 'bg-card text-fg ring-1 ring-line', icon: 'bg-accent text-primary', sub: 'text-muted-fg' },
} as const;

function Tile({ i, to, seg, label, icon, value, count, cur, entries, tone, pulse, extra }: {
  i: number; to: 'pagamentos' | 'calendario'; seg?: Seg; label: string; icon: React.ReactNode; value: number; count: number; cur: Currency; entries: Entry[]; tone: keyof typeof TONES; pulse?: boolean; extra?: string;
}) {
  const t = TONES[tone];
  const unique = [...new Map(entries.map((e) => [e.client.id, e.client])).values()];
  const faces = unique.slice(0, 5);
  const clientsCount = unique.length;
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { ...spring, delay: 0.08 + i * 0.06 } }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }}>
      <Go to={to} seg={seg} label={`${label}: ${money(value, cur)}`} className={`group relative flex h-full min-h-[150px] flex-col rounded-3xl p-4 shadow-soft transition lg:p-5 ${t.box}`}>
        <div className="flex items-center justify-between">
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${t.icon}`}>{icon}</span>
          {pulse ? (
            <motion.span className="h-2.5 w-2.5 rounded-full bg-current" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
          ) : (
            <ArrowUpRight size={18} className="opacity-40 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
          )}
        </div>
        <p className={`mt-3 text-xs font-bold ${t.sub}`}>{label}</p>
        <CountUp value={value} cur={cur} className="font-display text-xl font-bold lg:text-2xl" />
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="flex items-center -space-x-1.5">
            {faces.map((c, k) => (
              <motion.span
                key={c.id}
                title={c.name}
                className="person-dot h-4 w-4 rounded-full ring-2 ring-white/80"
                style={personVars(c.color)}
                initial={{ scale: 0 }}
                animate={{ scale: 1, transition: { delay: 0.3 + k * 0.05, ...spring } }}
              />
            ))}
            {clientsCount > faces.length && <span className={`pl-2.5 text-[11px] font-bold ${t.sub}`}>+{clientsCount - faces.length}</span>}
          </div>
          <span className={`text-xs font-bold tabular-nums ${t.sub}`}>{count === 0 ? '—' : `${count}×`}</span>
        </div>
        {extra && <p className={`mt-1 text-[11px] font-bold ${t.sub}`}>{extra}</p>}
      </Go>
    </motion.div>
  );
}

/** Anel de progresso do mês. */
function Ring({ pct }: { pct: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[68px] w-[68px] shrink-0">
      <svg width="68" height="68" viewBox="0 0 68 68" className="-rotate-90">
        <circle cx="34" cy="34" r={r} fill="none" stroke="rgb(var(--muted))" strokeWidth="7" />
        <motion.circle cx="34" cy="34" r={r} fill="none" stroke="rgb(var(--ok))" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - pct / 100) }} transition={{ duration: 1.2, ease: [0.2, 0.8, 0.2, 1], delay: 0.3 }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-display text-sm font-bold">{pct}%</span>
    </div>
  );
}

/** Número que sobe até o valor. */
function CountUp({ value, cur, className }: { value: number; cur: Currency; className: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(0);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / 700);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(a + (value - a) * eased);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <p className={`tabular-nums leading-tight ${className}`}>{money(Math.round(shown * 100) / 100, cur)}</p>;
}


/** Quanto entrou: últimos 7 dias, últimos 30 dias ou por quinzena do mês. */
function Received({ received, today, tz, cur }: { received: { amount: number; received_at: string | null }[]; today: string; tz: string; cur: Currency }) {
  const [mode, setMode] = useState<'7' | '30' | 'q'>('7');
  const days = received
    .filter((p) => p.received_at)
    .map((p) => ({ amount: p.amount, day: todayIn(tz, new Date(p.received_at as string)) }));
  const since = (n: number) => days.filter((d) => d.day > addDays(today, -n) && d.day <= today);
  const last7 = since(7);
  const last30 = since(30);
  const month = today.slice(0, 7);
  const inMonth = days.filter((d) => d.day.startsWith(month));
  const q1 = total(inMonth.filter((d) => Number(d.day.slice(8)) <= 15));
  const q2 = total(inMonth.filter((d) => Number(d.day.slice(8)) > 15));
  const inSecond = Number(today.slice(8)) > 15;
  const MODES = [
    { id: '7' as const, label: '7 dias' },
    { id: '30' as const, label: '30 dias' },
    { id: 'q' as const, label: 'Quinzenas' },
  ];
  const list = mode === '7' ? last7 : last30;

  // mini barras: um ponto por dia (7 ou 30 dias)
  const n = mode === '7' ? 7 : 30;
  const perDay = Array.from({ length: n }, (_, i) => {
    const d = addDays(today, i - n + 1);
    return total(days.filter((x) => x.day === d));
  });
  const max = Math.max(...perDay, 1);

  return (
    <div className="card h-full p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-sm font-bold text-muted-fg"><CheckCircle2 size={15} className="text-ok" /> Recebido</p>
        <div className="flex rounded-full bg-muted p-1">
          {MODES.map((m) => (
            <button key={m.id} onClick={() => setMode(m.id)} aria-pressed={mode === m.id} className="relative rounded-full px-2.5 py-1 text-[11px] font-bold sm:px-3 sm:text-xs">
              {mode === m.id && <motion.span layoutId="rec-pill" className="absolute inset-0 rounded-full bg-card shadow-soft" transition={spring} />}
              <span className={`relative ${mode === m.id ? 'text-fg' : 'text-muted-fg'}`}>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresenceSwap k={mode}>
        {mode === 'q' ? (
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              { label: '1ª quinzena', sub: '1 a 15', v: q1, now: !inSecond },
              { label: '2ª quinzena', sub: '16 ao fim', v: q2, now: inSecond },
            ].map((q, i) => (
              <div key={q.label} className={`rounded-2xl p-3 ${q.now ? 'bg-ok-soft' : 'bg-accent'}`}>
                <p className="text-xs font-bold text-muted-fg">{q.label} {q.now && <span className="text-ok">· agora</span>}</p>
                <CountUp value={q.v} cur={cur} className="font-display text-xl font-bold text-ok" />
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-card">
                  <motion.div className="h-full rounded-full bg-ok" initial={{ width: 0 }} animate={{ width: `${(q.v / Math.max(q1, q2, 1)) * 100}%` }} transition={{ ...spring, delay: 0.1 + i * 0.08 }} />
                </div>
                <p className="mt-1 text-[11px] text-muted-fg">dias {q.sub}</p>
              </div>
            ))}
          </div>
        ) : (
          <Go to="historico" label="Ver histórico" className="group mt-2 block">
            <div className="flex items-end justify-between gap-3">
              <div>
                <CountUp value={total(list)} cur={cur} className="font-display text-3xl font-bold text-ok" />
                <p className="text-xs text-muted-fg">{list.length} {list.length === 1 ? 'pagamento' : 'pagamentos'} nos últimos {n} dias</p>
              </div>
              <ArrowUpRight size={18} className="mb-1 text-muted-fg transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-fg" />
            </div>
            <div className="mt-3 flex h-12 items-end gap-[3px]">
              {perDay.map((v, i) => (
                <motion.span
                  key={i}
                  className={`flex-1 rounded-sm ${v > 0 ? 'bg-ok' : 'bg-muted'}`}
                  initial={{ height: 0 }}
                  animate={{ height: `${v > 0 ? Math.max(12, (v / max) * 100) : 8}%` }}
                  transition={{ ...spring, delay: i * (mode === '7' ? 0.04 : 0.012) }}
                />
              ))}
            </div>
          </Go>
        )}
      </AnimatePresenceSwap>
    </div>
  );
}

function AnimatePresenceSwap({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Destaque do topo: o que entra hoje. Zerado = tela calma. */
function TodayHero({ list, recToday, recTodayCount, lateTotal, lateCount, repeat, cur }: {
  list: Entry[]; recToday: number; recTodayCount: number; lateTotal: number; lateCount: number; repeat: ReturnType<typeof repeatLate>; cur: Currency;
}) {
  const v = total(list);
  const empty = list.length === 0;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-4">
      <Go to="pagamentos" seg="today" label="Ver recebimentos de hoje" className={`group relative block overflow-hidden rounded-3xl p-5 shadow-soft transition active:scale-[0.99] lg:p-7 ${empty ? 'bg-card ring-1 ring-line' : 'bg-side text-side-fg shadow-glow dark:ring-1 dark:ring-line'}`}>
        {!empty && (
          <motion.span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-hl/15" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }} />
        )}
        <div className="relative flex items-start justify-between gap-3">
          <div>
            <p className={`text-sm font-bold ${empty ? 'text-muted-fg' : 'opacity-90'}`}>Para receber hoje</p>
            {empty ? (
              <p className="mt-1 flex items-center gap-2 font-display text-3xl font-bold text-ok lg:text-4xl">
                <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}>
                  <CheckCircle2 size={32} />
                </motion.span>
                Nada hoje
              </p>
            ) : (
              <CountUp value={v} cur={cur} className="font-display text-4xl font-bold text-hl lg:text-5xl" />
            )}
            <p className={`mt-1 text-sm ${empty ? 'text-muted-fg' : 'opacity-90'}`}>
              {empty ? 'Nenhum cliente paga hoje.' : `${list.length} ${list.length === 1 ? 'cliente paga' : 'clientes pagam'} hoje`}
              {recTodayCount > 0 && ` · ${money(recToday, cur)} já recebido`}
            </p>
          </div>
          <ArrowUpRight size={20} className="opacity-50 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100" />
        </div>

        {!empty && (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {list.map((e, i) => (
              <motion.span
                key={e.key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0, transition: { delay: 0.15 + i * 0.05 } }}
                className="flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-sm font-bold"
              >
                <span className="rounded-[30%] bg-card"><Avatar name={e.client.name} color={e.client.color} size={26} /></span>
                {e.client.name.split(' ')[0]}
                <span className="tabular-nums opacity-85">{money(e.amount, e.currency)}</span>
              </motion.span>
            ))}
          </div>
        )}
      </Go>
      {lateCount > 0 && (
        <Go to="pagamentos" seg="late" label="Ver atrasados" className="mt-2 flex items-center gap-2 rounded-2xl px-3 py-2 text-sm font-bold text-bad transition hover:bg-bad-soft">
          <motion.span className="h-2 w-2 rounded-full bg-bad" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1.4, repeat: Infinity }} />
          Também há {money(lateTotal, cur)} em atraso ({lateCount})
          <ArrowUpRight size={14} />
        </Go>
      )}
      {repeat.length > 0 && (
        <Go to="pagamentos" seg="late" label="Ver quem deve mais de uma vez" className="mt-1 flex items-start gap-3 rounded-2xl bg-bad-soft p-3 text-sm text-bad transition hover:brightness-95">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">
            <b className="block">Atrasado mais de uma vez</b>
            {repeat.slice(0, 3).map((r) => (
              <span key={r.id} className="mt-1 flex justify-between gap-3">
                <span className="truncate">{r.name}: faltam {r.n}</span>
                <b className="tabular-nums">{money(r.total, cur)}</b>
              </span>
            ))}
            {repeat.length > 3 && <span className="mt-1 block font-bold">Ver mais {repeat.length - 3}</span>}
          </span>
        </Go>
      )}
    </motion.div>
  );
}

/** Card único: "Mês" (já recebido x o que falta) ou "30 dias" (o que vai entrar). Cada pedaço leva à tela certa. */
function Outlook(p: {
  received: number; late: number; lateN: number; todayV: number; todayN: number; week: number; weekN: number;
  rest: number; restN: number; after7in30: number; after7in30N: number; monthEnd: string; cur: Currency;
}) {
  const cur = p.cur;
  const [mode, setMode] = useState<'mes' | '30'>('mes');
  const [hover, setHover] = useState<string | null>(null);
  type Part = { k: string; label: string; v: number; n?: number; cls: string; to?: 'pagamentos' | 'calendario' | 'historico'; seg?: Seg };
  const parts: Part[] =
    mode === 'mes'
      ? [
          { k: 'rec', label: 'Já recebido', v: p.received, cls: 'bg-ok', to: 'historico' },
          { k: 'late', label: 'Atrasado', v: p.late, n: p.lateN, cls: 'bg-bad', to: 'pagamentos', seg: 'late' },
          { k: 'today', label: 'Hoje', v: p.todayV, n: p.todayN, cls: 'bg-hl', to: 'pagamentos', seg: 'today' },
          { k: 'rest', label: `Até ${dateBR(p.monthEnd)}`, v: p.rest, n: p.restN, cls: 'bg-primary/35', to: 'calendario' },
        ]
      : [
          { k: 'late', label: 'Atrasado', v: p.late, n: p.lateN, cls: 'bg-bad', to: 'pagamentos', seg: 'late' },
          { k: 'today', label: 'Hoje', v: p.todayV, n: p.todayN, cls: 'bg-hl', to: 'pagamentos', seg: 'today' },
          { k: 'week', label: 'Próx. 7 dias', v: p.week, n: p.weekN, cls: 'bg-primary', to: 'pagamentos', seg: 'week' },
          { k: 'later', label: 'Dia 8 ao 30', v: p.after7in30, n: p.after7in30N, cls: 'bg-primary/35', to: 'calendario' },
        ];
  const missing = mode === 'mes' ? p.late + p.todayV + p.rest : p.late + p.todayV + p.week + p.after7in30;
  const all = parts.reduce((a, x) => a + x.v, 0) || 1;
  const pct = Math.round((p.received / (p.received + p.late + p.todayV + p.rest || 1)) * 100);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }} className="card mb-4 p-5 lg:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-muted-fg">{mode === 'mes' ? 'Ainda falta receber no mês' : 'Vai entrar nos próximos 30 dias'}</p>
        <div className="flex shrink-0 rounded-full bg-muted p-1">
          {(['mes', '30'] as const).map((m) => (
            <button key={m} onClick={() => { setMode(m); setHover(null); }} aria-pressed={mode === m} className="relative rounded-full px-3 py-1 text-xs font-bold">
              {mode === m && <motion.span layoutId="outlook-pill" className="absolute inset-0 rounded-full bg-card shadow-soft" transition={spring} />}
              <span className={`relative ${mode === m ? 'text-fg' : 'text-muted-fg'}`}>{m === 'mes' ? 'Mês' : '30 dias'}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-end justify-between gap-2">
        <CountUp value={missing} cur={cur} className="font-display text-3xl font-bold lg:text-4xl" />
        {mode === 'mes' && <p className="pb-1 text-xs font-bold text-ok">{pct}% do mês já recebido</p>}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={mode} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          <div className="mt-4 flex h-3.5 gap-1" onMouseLeave={() => setHover(null)}>
            {parts.filter((x) => x.v > 0).map((x, i) => (
              <motion.span
                key={x.k}
                onMouseEnter={() => setHover(x.k)}
                className={`h-full rounded-full ${x.cls}`}
                style={{ flex: `${Math.max(x.v / all, 0.02)} 1 0%` }}
                initial={{ scaleX: 0, originX: 0 }}
                animate={{ scaleX: 1, opacity: hover && hover !== x.k ? 0.3 : 1, scaleY: hover === x.k ? 1.45 : 1 }}
                transition={{ ...spring, delay: 0.05 + i * 0.07 }}
              />
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {parts.map((x) => (
              <Go
                key={x.k}
                to={x.to ?? 'pagamentos'}
                seg={x.seg}
                label={`${x.label}: ${money(x.v, cur)}`}
                className={`group flex items-center gap-2.5 rounded-2xl p-2.5 transition hover:bg-accent ${hover && hover !== x.k ? 'opacity-40' : ''}`}
              >
                <span className={`h-3 w-3 shrink-0 rounded-full ${x.cls}`} />
                <span className="min-w-0 flex-1" onMouseEnter={() => setHover(x.k)} onMouseLeave={() => setHover(null)}>
                  <span className="block truncate text-[11px] font-bold text-muted-fg">{x.label}{x.n ? ` · ${x.n}×` : ''}</span>
                  <span className="block font-display text-base font-bold tabular-nums">{money(x.v, cur)}</span>
                </span>
                <ArrowUpRight size={14} className="shrink-0 text-muted-fg opacity-0 transition group-hover:opacity-100" />
              </Go>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}
