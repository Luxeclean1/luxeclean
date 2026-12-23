'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check, CheckCheck, ChevronDown, Clock, X } from 'lucide-react';
import { useData } from '@/lib/data';
import { addDays, dateBR, diffDays, freqLabel, money, relativeLabel } from '@/lib/schedule';
import { forecast, total, type Entry } from '@/lib/forecast';
import { navIntent } from '@/lib/route';
import { PostponeSheet } from '@/components/PaymentCard';
import { Avatar } from '@/components/ui';

type Seg = 'late' | 'today' | 'd5' | 'week';
const SEGS: { id: Seg; label: string }[] = [
  { id: 'late', label: 'Atrasados' },
  { id: 'today', label: 'Hoje' },
  { id: 'd5', label: '5 dias' },
  { id: 'week', label: '7 dias' },
];
const spring = { type: 'spring', stiffness: 320, damping: 30 } as const;

export default function PaymentsPage() {
  const { ready, clients, payments, today, settings } = useData();
  const [seg, setSeg] = useState<Seg>(() => {
    const s = navIntent.segment as Seg | null;
    navIntent.segment = null;
    return s && SEGS.some((x) => x.id === s) ? s : 'today';
  });
  const cur = settings.default_currency;

  const all = useMemo(() => forecast(clients, payments, today, 7), [clients, payments, today]);
  const lists: Record<Seg, Entry[]> = useMemo(
    () => ({
      late: all.filter((e) => e.kind === 'late'),
      today: all.filter((e) => e.kind !== 'late' && e.date === today),
      d5: all.filter((e) => e.kind !== 'late' && e.date > today && e.date <= addDays(today, 5)),
      week: all.filter((e) => e.kind !== 'late' && e.date > today && e.date <= addDays(today, 7)),
    }),
    [all, today],
  );

  // começa no primeiro filtro que tem algo, se o de hoje estiver vazio
  const chose = useRef(false);
  useEffect(() => {
    if (!ready || chose.current) return;
    chose.current = true;
    if (lists[seg].length === 0) {
      const first = SEGS.find((s) => lists[s.id].length > 0);
      if (first) setSeg(first.id);
    }
  }, [ready, lists, seg]);

  const list = lists[seg];
  const groups = useMemo(() => {
    const m = new Map<string, Entry[]>();
    for (const e of list) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return [...m.entries()];
  }, [list]);

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 text-3xl font-bold">Pagamentos</h1>

      {/* filtros */}
      <div className="mb-6 grid grid-cols-4 gap-1 rounded-2xl bg-muted p-1">
        {SEGS.map((s) => {
          const active = seg === s.id;
          const n = lists[s.id].length;
          return (
            <button key={s.id} onClick={() => setSeg(s.id)} aria-pressed={active} className="relative rounded-xl px-1 py-2.5 text-center">
              {active && <motion.span layoutId="seg-pill" className="absolute inset-0 rounded-xl bg-card shadow-soft" transition={spring} />}
              <span className={`relative block text-xs font-bold sm:text-sm ${active ? (s.id === 'late' ? 'text-bad' : 'text-fg') : 'text-muted-fg'}`}>{s.label}</span>
              <span className={`relative mt-0.5 block font-display text-lg font-bold tabular-nums leading-none ${active ? (s.id === 'late' && n ? 'text-bad' : 'text-fg') : 'text-muted-fg/70'}`}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* total do filtro */}
      <AnimatePresence mode="wait">
        <motion.div key={seg} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
          <div className="mb-5 flex items-baseline justify-between gap-3 border-b border-line pb-4">
            <p className="text-sm font-semibold text-muted-fg">
              {seg === 'late' ? 'Total em atraso' : seg === 'today' ? 'Para receber hoje' : seg === 'd5' ? 'Próximos 5 dias' : 'Próximos 7 dias'}
            </p>
            <p className={`font-display text-2xl font-bold tabular-nums ${seg === 'late' && list.length ? 'text-bad' : ''}`}>{money(total(list), cur)}</p>
          </div>

          {groups.length === 0 ? (
            <div className="flex flex-col items-center py-16 text-center">
              <motion.span initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-ok-soft text-ok">
                <CheckCheck size={26} />
              </motion.span>
              <p className="font-bold">{seg === 'late' ? 'Nada atrasado' : 'Nada para este período'}</p>
            </div>
          ) : seg === 'late' ? (
            <LateList entries={list} />
          ) : (
            <div className="space-y-6">
              {groups.map(([date, entries], gi) => (
                <section key={date} className="sm:grid sm:grid-cols-[64px_1fr] sm:gap-3">
                  {/* data */}
                  <div className="relative hidden pt-1 text-center sm:block">
                    <p className={`font-display text-2xl font-bold leading-none ${date === today ? 'text-hl' : ''}`}>{date.slice(8)}</p>
                    <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-muted-fg">
                      {new Date(`${date}T12:00:00Z`).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '')}
                    </p>
                    {gi < groups.length - 1 && <span className="absolute bottom-[-1.5rem] left-1/2 top-14 w-px -translate-x-1/2 bg-line" />}
                  </div>
                  <div>
                    <p className="mb-2 flex items-center justify-between text-xs font-bold text-muted-fg">
                      <span>
                        <span className={`mr-1.5 font-display text-sm sm:hidden ${date === today ? 'text-hl' : 'text-fg'}`}>{dateBR(date)}</span>
                        {relativeLabel(date, today)}
                      </span>
                      <span className="tabular-nums">{money(total(entries), cur)}</span>
                    </p>
                    <div className="space-y-2">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {entries.map((e, i) => (
                          <Row key={e.key} e={e} i={i} />
                        ))}
                      </AnimatePresence>
                    </div>
                  </div>
                </section>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Atrasados por cliente: quem deve mais de um aparece uma vez, com a conta; tocar abre cada vencimento. */
function LateList({ entries }: { entries: Entry[] }) {
  const { settings } = useData();
  const [open, setOpen] = useState<string | null>(null);
  const by = new Map<string, Entry[]>();
  for (const e of entries) by.set(e.client.id, [...(by.get(e.client.id) ?? []), e]);
  return (
    <div className="space-y-2">
      <AnimatePresence mode="popLayout" initial={false}>
        {[...by.entries()].map(([id, es], i) => {
          if (es.length === 1) return <Row key={es[0].key} e={es[0]} i={i} />;
          const c = es[0].client;
          const isOpen = open === id;
          return (
            <motion.div layout="position" key={id} exit={{ opacity: 0 }} className="relative overflow-hidden rounded-2xl border border-line bg-card shadow-soft">
              <span className="absolute inset-y-0 left-0 w-1 bg-bad" />
              <button onClick={() => setOpen(isOpen ? null : id)} aria-expanded={isOpen} className="flex min-h-[64px] w-full items-center gap-3 p-3 pl-4 text-left transition hover:bg-accent">
                <Avatar name={c.name} color={c.color} size={38} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{c.name}</span>
                  <span className="block truncate text-xs font-bold text-bad">Faltam {es.length} pagamentos</span>
                </span>
                <span className="font-display text-base font-bold tabular-nums text-bad">{money(total(es), settings.default_currency)}</span>
                <ChevronDown size={18} className={`shrink-0 text-muted-fg transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                    <div className="space-y-2 bg-accent p-3 pl-4">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {es.map((e, k) => <Row key={e.key} e={e} i={k} />)}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function Row({ e, i }: { e: Entry; i: number }) {
  const { confirmReceived, markNotReceived, postpone, today } = useData();
  const [postponeOpen, setPostponeOpen] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  const p = e.payment;
  const late = e.kind === 'late';
  const projected = e.kind === 'projected';
  const daysLate = late ? diffDays(today, e.date) : 0;

  function received() {
    if (!p) return;
    const r = okRef.current?.getBoundingClientRect();
    if (r && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      confetti({
        particleCount: 40,
        spread: 55,
        startVelocity: 24,
        scalar: 0.75,
        ticks: 110,
        colors: ['#C2A36E', '#0F4541', '#E3D9C7', '#7FA898', '#745D37'],
        origin: { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight },
      });
    }
    confirmReceived(p.id);
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0, transition: { delay: i * 0.04 } }}
      exit={{ opacity: 0, x: 60, scale: 0.96, transition: { duration: 0.22 } }}
      className={`group relative flex flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden rounded-2xl border p-3 pl-4 transition sm:flex-nowrap ${
        projected ? 'border-dashed border-line bg-transparent' : 'border-line bg-card shadow-soft hover:border-primary/40'
      }`}
    >
      {/* faixa de status */}
      {!projected && <span className={`absolute inset-y-0 left-0 w-1 ${late ? 'bg-bad' : e.date === today ? 'bg-hl' : 'bg-primary/40'}`} />}

      <div className={projected ? 'opacity-55' : ''}>
        <Avatar name={e.client.name} color={e.client.color} size={38} />
      </div>
      <div className={`min-w-0 flex-1 ${projected ? 'opacity-60' : ''}`}>
        <p className="truncate text-sm font-bold">{e.client.name}</p>
        <p className="truncate text-xs text-muted-fg">
          {late ? <span className="font-bold text-bad">{daysLate === 0 ? 'Venceu hoje' : `Venceu ${dateBR(e.date)}, há ${daysLate} ${daysLate === 1 ? 'dia' : 'dias'}`}</span> : freqLabel(e.client)}
          {p?.status === 'postponed' && ' · adiado'}
          {projected && ' · previsto'}
        </p>
      </div>
      <p className={`font-display text-base font-bold tabular-nums ${projected ? 'text-muted-fg' : late ? 'text-bad' : ''}`}>{money(e.amount, e.currency)}</p>

      {p && (
        <div className="flex basis-full items-center justify-end gap-1 sm:basis-auto">
          <IconBtn label="Recebi" refEl={okRef} onClick={received} className="bg-ok text-onstatus hover:bg-ok/90">
            <Check size={17} strokeWidth={3} />
          </IconBtn>
          {p.status !== 'overdue' && (late || e.date === today) && (
            <IconBtn label="Não recebi" onClick={() => markNotReceived(p.id)} className="text-bad hover:bg-bad-soft">
              <X size={17} strokeWidth={3} />
            </IconBtn>
          )}
          <IconBtn label="Adiar" onClick={() => setPostponeOpen(true)} className="text-warn hover:bg-warn-soft">
            <Clock size={17} strokeWidth={2.5} />
          </IconBtn>
        </div>
      )}

      {p && (
        <PostponeSheet
          open={postponeOpen}
          onClose={() => setPostponeOpen(false)}
          base={e.date > today ? e.date : today}
          today={today}
          onPick={(d) => {
            postpone(p.id, d);
            setPostponeOpen(false);
          }}
        />
      )}
    </motion.div>
  );
}

function IconBtn({ label, onClick, className, children, refEl }: { label: string; onClick: () => void; className: string; children: React.ReactNode; refEl?: React.Ref<HTMLButtonElement> }) {
  return (
    <motion.button
      ref={refEl}
      onClick={onClick}
      aria-label={label}
      title={label}
      whileTap={{ scale: 0.85 }}
      whileHover={{ y: -2 }}
      className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${className}`}
    >
      {children}
    </motion.button>
  );
}
