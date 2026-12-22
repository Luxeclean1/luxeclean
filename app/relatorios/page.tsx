'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, Loader2 } from 'lucide-react';
import { useData } from '@/lib/data';
import { buildReport, fmtMoney, generatedAt, monthName, type Change, type Report, type ReportPeriod } from '@/lib/report';
import { shiftMonth } from '@/lib/evolution';
import { HASH_ROUTER } from '@/lib/route';

type Kind = 'month' | '30d';

export default function ReportsPage() {
  const { clients, payments, today, settings, ready, toast } = useData();
  const thisMonth = today.slice(0, 7);
  const [kind, setKind] = useState<Kind>('month');
  const [month, setMonth] = useState(thisMonth);
  const [busy, setBusy] = useState(false);
  const [dir, setDir] = useState(0);
  const period: ReportPeriod = kind === 'month' ? { kind: 'month', month } : { kind: '30d' };
  const r = useMemo(() => buildReport(clients, payments, period, today, settings.timezone, settings.default_currency), [clients, payments, kind, month, today, settings.timezone, settings.default_currency]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = kind === 'month' ? month : '30d';

  function step(n: number) {
    const next = shiftMonth(month, n);
    if (next > thisMonth) return;
    setDir(n);
    setMonth(next);
  }

  async function download() {
    setBusy(true);
    try {
      const [{ reportPdf }, logo] = await Promise.all([
        import('@/lib/reportPdf'),
        fetch(HASH_ROUTER ? 'luxeclean-logo.png' : '/luxeclean-logo.png').then((x) => (x.ok ? x.arrayBuffer() : undefined)).catch(() => undefined),
      ]);
      const bytes = await reportPdf(r, generatedAt(new Date(), settings.timezone), logo);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = r.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      console.error(e);
      toast({ text: 'Não deu para gerar o PDF. Tente de novo.', tone: 'danger' });
    } finally {
      setBusy(false);
    }
  }

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-muted/50" />;

  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-10">
      <header className="mb-2">
        <h1 className="font-display text-4xl font-bold tracking-tight">Relatórios</h1>
        <p className="mt-1 text-muted-fg">Quanto a empresa recebeu, pronto para baixar em PDF.</p>
      </header>

      {/* período */}
      <section className="card flex flex-wrap items-center justify-between gap-3 p-3">
        <div className="flex rounded-full bg-accent p-1 text-sm font-semibold">
          {([['month', 'Mês'], ['30d', 'Últimos 30 dias']] as const).map(([k, label]) => (
            <button key={k} onClick={() => setKind(k)} className={`relative rounded-full px-4 py-1.5 ${kind === k ? 'text-primary-fg' : 'text-muted-fg'}`}>
              {kind === k && <motion.span layoutId="rep-kind" className="absolute inset-0 rounded-full bg-primary" transition={{ type: 'spring', stiffness: 500, damping: 34 }} />}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {kind === 'month' ? (
            <motion.div key="m" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="flex items-center gap-1">
              <button onClick={() => step(-1)} aria-label="Mês anterior" className="flex h-9 w-9 items-center justify-center rounded-full text-primary hover:bg-accent active:scale-90"><ChevronLeft size={20} /></button>
              <span className="min-w-[150px] text-center font-display font-bold">{monthName(month)}</span>
              <button onClick={() => step(1)} disabled={month >= thisMonth} aria-label="Próximo mês" className="flex h-9 w-9 items-center justify-center rounded-full text-primary hover:bg-accent active:scale-90 disabled:opacity-30"><ChevronRight size={20} /></button>
            </motion.div>
          ) : (
            <motion.p key="d" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="px-2 text-sm font-semibold text-muted-fg">{r.note?.replace(/\.$/, '')}</motion.p>
          )}
        </AnimatePresence>
      </section>

      {/* resumo + baixar */}
      <motion.section layout className="relative overflow-hidden rounded-2xl bg-primary p-6 text-primary-fg shadow-soft">
        <motion.div aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-hl/25 blur-3xl" animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 6, repeat: Infinity }} />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary-fg/70">Total recebido · {r.subtitle}</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={key + r.total} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="font-display text-4xl font-bold tabular-nums">
                {fmtMoney(r.total, r.currency)}
              </motion.p>
            </AnimatePresence>
            <p className="mt-1 text-sm text-primary-fg/80">
              {r.count ? `${r.count} ${r.count === 1 ? 'recebimento' : 'recebimentos'} de ${r.rows.length} ${r.rows.length === 1 ? 'cliente' : 'clientes'}` : 'Nenhum recebimento neste período'}
            </p>
          </div>
          <motion.button whileTap={{ scale: 0.96 }} onClick={download} disabled={busy} className="flex items-center gap-2 rounded-full bg-hl px-5 py-3 font-bold text-hl-fg shadow-glow disabled:opacity-70">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />}
            {busy ? 'Gerando…' : 'Baixar PDF'}
          </motion.button>
        </div>
      </motion.section>

      {/* prévia do PDF */}
      <div className="flex items-center gap-2 px-1 pt-2 text-sm font-semibold text-muted-fg"><FileText size={16} /> Prévia do PDF</div>
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.section
          key={key}
          initial={{ opacity: 0, x: dir >= 0 ? 24 : -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: dir >= 0 ? -24 : 24 }}
          transition={{ duration: 0.22 }}
          className="overflow-hidden rounded-2xl border border-line px-5 py-8 shadow-soft sm:px-10"
          style={{ background: '#faf5f0', color: '#2e2925' }}
        >
          <div className="flex flex-col items-center text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={HASH_ROUTER ? 'luxeclean-logo.png' : '/luxeclean-logo.png'} alt="Luxe Clean" className="h-16 w-16 sm:h-20 sm:w-20" />
            <h2 className="mt-4 text-2xl sm:text-3xl" style={{ fontFamily: 'Times New Roman, Times, serif' }}>{r.title}</h2>
            <p className="mt-1 italic" style={{ fontFamily: 'Times New Roman, Times, serif', color: '#766d64' }}>{r.subtitle}</p>
            <span className="mt-3 h-px w-16" style={{ background: '#c2a36e', height: 1.5 }} />
            {r.note && <p className="mt-3 text-xs" style={{ color: '#947d53' }}>{r.note}</p>}
          </div>
          <EvolutionBlock r={r} />
          <div className="mt-5 overflow-hidden text-sm" style={{ fontFamily: 'Helvetica, Arial, sans-serif' }}>
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-3 py-2.5 text-xs font-bold sm:gap-x-10" style={{ background: '#f2ebde', color: '#72613f' }}>
              <span>Cliente</span>
              <span className="text-right">Recebimentos</span>
              <span className="w-24 text-right">Total recebido</span>
            </div>
            {r.rows.length ? (
              r.rows.map((row, i) => (
                <motion.div key={row.clientId} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-3 py-2.5 sm:gap-x-10" style={{ borderTop: i ? '1px solid #e3d9c7' : undefined }}>
                  <span className="truncate">{row.name}</span>
                  <span className="text-right tabular-nums">{row.count}</span>
                  <span className="w-24 text-right tabular-nums">{fmtMoney(row.total, r.currency)}</span>
                </motion.div>
              ))
            ) : (
              <p className="px-3 py-4 text-center" style={{ color: '#766d64' }}>Nenhum recebimento registrado neste período.</p>
            )}
            <div className="grid grid-cols-[1fr_auto_auto] gap-x-4 px-3 py-3 text-base font-bold sm:gap-x-10" style={{ background: '#f0e3cf', borderTop: '2.5px solid #c2a36e' }}>
              <span>Total</span>
              <span className="text-right tabular-nums">{r.count}</span>
              <span className="w-24 text-right tabular-nums">{fmtMoney(r.total, r.currency)}</span>
            </div>
          </div>
        </motion.section>
      </AnimatePresence>
    </div>
  );
}

const PAPER = { card: '#f5eee4', gold: '#c2a36e', barOff: '#e6d8bf', head: '#72613f', foot: '#a09891', sub: '#766d64', up: '#1e7a6f', down: '#c2301f', neutral: '#947d53' };

/** "Evolução": frase, 3 flechas e mini gráfico — igual ao PDF, com animação. */
function EvolutionBlock({ r }: { r: Report }) {
  const e = r.evo;
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...e.bars.map((b) => b.value), 1);
  const shown = hover ?? e.bars.length - 1;
  return (
    <div className="mt-6 rounded-2xl p-4 sm:p-5" style={{ background: PAPER.card, fontFamily: 'Helvetica, Arial, sans-serif' }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[11px] font-bold tracking-wider" style={{ color: PAPER.neutral }}>EVOLUÇÃO</span>
        {!e.first && <span className="text-[11px]" style={{ color: PAPER.foot }}>comparado com {e.versus}</span>}
      </div>
      <p className="mt-1.5 text-base italic sm:text-lg" style={{ fontFamily: 'Times New Roman, Times, serif' }}>{e.sentence}</p>

      <div className="mt-4 grid gap-5 sm:grid-cols-[1.7fr_1fr] sm:items-end">
        {e.first ? (
          <div className="py-4 text-center">
            <p className="text-lg italic" style={{ fontFamily: 'Times New Roman, Times, serif', color: PAPER.sub }}>Primeiro período registrado</p>
            <p className="text-xs" style={{ color: PAPER.foot }}>A comparação aparece no próximo relatório.</p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <Indicator c={e.received} mode="pct" label="Recebido" before={`antes: ${fmtMoney(e.received.before, r.currency)}`} i={0} />
            <Indicator c={e.payers} mode="diff" label="Clientes que pagaram" before={`antes: ${e.payers.before}`} i={1} />
            <Indicator c={e.ticket} mode="pct" label="Média por recebimento" before={`antes: ${fmtMoney(e.ticket.before, r.currency)}`} i={2} />
          </div>
        )}
        <div>
          <p className="mb-1 h-4 text-right text-[11px] font-semibold tabular-nums" style={{ color: PAPER.head }}>
            {e.bars[shown].label}: {fmtMoney(e.bars[shown].value, r.currency)}
          </p>
          <div className="flex h-20 items-end gap-1.5" onMouseLeave={() => setHover(null)}>
            {e.bars.map((b, i) => (
              <button key={b.month} type="button" aria-label={`${b.label}: ${fmtMoney(b.value, r.currency)}`} onMouseEnter={() => setHover(i)} onClick={() => setHover(hover === i ? null : i)} className="flex h-full flex-1 items-end">
                <motion.span
                  className="block w-full rounded-[4px]"
                  style={{ background: b.current || hover === i ? PAPER.gold : PAPER.barOff }}
                  initial={{ height: 0 }}
                  animate={{ height: `${b.value > 0 ? Math.max(4, (b.value / max) * 100) : 2}%` }}
                  transition={{ delay: 0.1 + i * 0.05, duration: 0.5, ease: 'easeOut' }}
                />
              </button>
            ))}
          </div>
          <div className="mt-1 flex gap-1.5">
            {e.bars.map((b, i) => (
              <span key={b.month} className={`flex-1 text-center text-[10px] ${b.current ? 'font-bold' : ''}`} style={{ color: b.current ? PAPER.head : PAPER.foot }}>{b.label}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Indicator({ c, mode, label, before, i }: { c: Change; mode: 'pct' | 'diff'; label: string; before: string; i: number }) {
  const sign = Math.sign(mode === 'pct' ? (c.pct ?? c.diff) : c.diff);
  const color = sign > 0 ? PAPER.up : sign < 0 ? PAPER.down : PAPER.neutral;
  const num = mode === 'pct' ? (c.pct === null ? (c.diff ? 'novo' : '0%') : `${c.pct > 0 ? '+' : ''}${c.pct}%`) : `${c.diff > 0 ? '+' : ''}${c.diff}`;
  return (
    <div className="text-center">
      <div className="flex items-center justify-center gap-1.5">
        <motion.span initial={{ scale: 0, y: sign > 0 ? 8 : sign < 0 ? -8 : 0 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.15 + i * 0.1 }} aria-hidden>
          {sign > 0 ? (
            <svg width="16" height="14" viewBox="0 0 16 14"><path d="M8 0 L16 14 L0 14 Z" fill={color} /></svg>
          ) : sign < 0 ? (
            <svg width="16" height="14" viewBox="0 0 16 14"><path d="M0 0 L16 0 L8 14 Z" fill={color} /></svg>
          ) : (
            <svg width="16" height="14" viewBox="0 0 16 14"><rect y="3" width="16" height="3" fill={color} /><rect y="9" width="16" height="3" fill={color} /></svg>
          )}
        </motion.span>
        <span className="text-xl font-bold tabular-nums sm:text-2xl" style={{ color }}>{num}</span>
      </div>
      <p className="mt-1 text-[11px] font-bold leading-tight" style={{ color: PAPER.head }}>{label}</p>
      <p className="text-[10px] tabular-nums" style={{ color: PAPER.foot }}>{before}</p>
    </div>
  );
}
