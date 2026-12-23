'use client';

import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { CalendarRange, ChevronRight, Download, FileText, Loader2, Check } from 'lucide-react';
import { useData } from '@/lib/data';
import { buildReport, generatedAt, monthName, type Report, type ReportPeriod } from '@/lib/report';
import { shiftMonth } from '@/lib/evolution';
import { receivedMonth } from '@/lib/summary';
import { money } from '@/lib/schedule';
import { HASH_ROUTER } from '@/lib/route';
import { Sheet } from '@/components/ui';

/** Relatórios: só baixar. O deste mês e o de 30 dias à mão; os outros meses ficam numa lista que abre no botão. */
export default function ReportsPage() {
  const { clients, payments, today, settings, ready, toast } = useData();
  const tz = settings.timezone;
  const cur = settings.default_currency;
  const thisMonth = today.slice(0, 7);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [openAll, setOpenAll] = useState(false);

  const make = (p: ReportPeriod) => buildReport(clients, payments, p, today, tz, cur);
  const month = useMemo(() => make({ kind: 'month', month: thisMonth }), [clients, payments, today, tz, cur]); // eslint-disable-line react-hooks/exhaustive-deps
  const last30 = useMemo(() => make({ kind: '30d' }), [clients, payments, today, tz, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  // todos os meses, do primeiro com recebimento (ou do primeiro cliente) até o mês passado, mais novo primeiro
  const months = useMemo(() => {
    const seen = payments.filter((p) => p.status === 'received').map((p) => receivedMonth(p, tz)).filter(Boolean) as string[];
    const firstClient = clients.map((c) => c.created_at?.slice(0, 7)).filter(Boolean) as string[];
    const first = [...seen, ...firstClient].sort()[0] ?? thisMonth;
    const out: { month: string; r: Report }[] = [];
    for (let m = shiftMonth(thisMonth, -1); m >= first && out.length < 120; m = shiftMonth(m, -1)) out.push({ month: m, r: make({ kind: 'month', month: m }) });
    return out;
  }, [clients, payments, today, tz, cur]); // eslint-disable-line react-hooks/exhaustive-deps

  async function download(key: string, r: Report) {
    if (busy) return;
    setBusy(key);
    try {
      const [{ reportPdf }, logo] = await Promise.all([
        import('@/lib/reportPdf'),
        fetch(HASH_ROUTER ? 'luxeclean-logo.png' : '/luxeclean-logo.png').then((x) => (x.ok ? x.arrayBuffer() : undefined)).catch(() => undefined),
      ]);
      const bytes = await reportPdf(r, generatedAt(new Date(), tz), logo);
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = r.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(key);
      setTimeout(() => setDone((d) => (d === key ? null : d)), 2000);
    } catch (e) {
      console.error(e);
      toast({ text: 'Não deu para gerar o PDF. Tente de novo.', tone: 'danger' });
    } finally {
      setBusy(null);
    }
  }

  if (!ready) return <div className="h-64 animate-pulse rounded-2xl bg-muted/50" />;

  const state = (key: string) => (busy === key ? 'busy' : done === key ? 'done' : 'idle');

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <header className="mb-6">
        <h1 className="font-display text-4xl font-bold tracking-tight">Relatórios</h1>
        <p className="mt-1 text-muted-fg">Toque para baixar o PDF de recebimentos.</p>
      </header>

      <div className="space-y-3">
        <ReportTile
          i={0}
          icon={<FileText size={20} />}
          title="Este mês"
          sub={monthName(thisMonth).split(" de ")[0]}
          r={month}
          cur={cur}
          state={state('month')}
          onClick={() => download('month', month)}
          strong
        />
        <ReportTile
          i={1}
          icon={<CalendarRange size={20} />}
          title="Últimos 30 dias"
          sub={`${ddmm(last30.from)} a ${ddmm(last30.to)}`}
          r={last30}
          cur={cur}
          state={state('30d')}
          onClick={() => download('30d', last30)}
        />
      </div>

      <motion.button
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}
        whileTap={{ scale: 0.98 }}
        onClick={() => setOpenAll(true)}
        className="mt-5 flex w-full items-center justify-between rounded-2xl border border-line px-5 py-4 text-left transition hover:bg-accent"
      >
        <span>
          <span className="block font-semibold">Todos os meses</span>
          <span className="text-sm text-muted-fg">{months.length ? `${months.length} ${months.length === 1 ? 'relatório' : 'relatórios'} anteriores` : 'Ainda não há meses anteriores'}</span>
        </span>
        <ChevronRight size={20} className="text-muted-fg" />
      </motion.button>

      <Sheet open={openAll} onClose={() => setOpenAll(false)} title="Todos os meses">
        {months.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-fg">Quando o mês virar, os relatórios anteriores aparecem aqui.</p>
        ) : (
          <ul className="-mx-1 max-h-[60vh] divide-y divide-line overflow-y-auto">
            {months.map(({ month: m, r }, i) => {
              const s = state(m);
              return (
                <motion.li key={m} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0, transition: { delay: Math.min(i, 10) * 0.025 } }}>
                  <button onClick={() => download(m, r)} disabled={!!busy} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition hover:bg-accent disabled:opacity-60">
                    <span className="flex-1">
                      <span className="block font-semibold">{monthName(m)}</span>
                      <span className="text-sm text-muted-fg">{r.count ? `${money(r.total, cur)} · ${r.count} ${r.count === 1 ? 'recebimento' : 'recebimentos'}` : 'Sem recebimentos'}</span>
                    </span>
                    <DownloadIcon state={s} />
                  </button>
                </motion.li>
              );
            })}
          </ul>
        )}
      </Sheet>
    </div>
  );
}

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function ReportTile({ i, icon, title, sub, r, cur, state, onClick, strong }: {
  i: number; icon: React.ReactNode; title: string; sub: string; r: Report; cur: Report['currency']; state: 'idle' | 'busy' | 'done'; onClick: () => void; strong?: boolean;
}) {
  return (
    <motion.button
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0, transition: { delay: i * 0.06 } }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      disabled={state === 'busy'}
      className={`flex w-full items-center gap-4 rounded-2xl p-5 text-left shadow-soft transition ${strong ? 'bg-primary text-primary-fg' : 'card'}`}
    >
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${strong ? 'bg-white/15' : 'bg-accent text-primary'}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-bold">{title}</span>
        <span className={`block truncate text-sm ${strong ? 'text-primary-fg/75' : 'text-muted-fg'}`}>
          {sub} · {r.count ? money(r.total, cur) : 'sem recebimentos'}
        </span>
      </span>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${strong ? 'bg-hl text-hl-fg shadow-glow' : 'bg-primary text-primary-fg'}`}>
        <DownloadIcon state={state} bare />
      </span>
    </motion.button>
  );
}

function DownloadIcon({ state, bare }: { state: 'idle' | 'busy' | 'done'; bare?: boolean }) {
  const icon = state === 'busy' ? <Loader2 size={18} className="animate-spin" /> : state === 'done' ? <Check size={18} strokeWidth={3} /> : <Download size={18} />;
  if (bare) return <motion.span key={state} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>{icon}</motion.span>;
  return (
    <motion.span key={state} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${state === 'done' ? 'bg-ok text-onstatus' : 'bg-accent text-primary'}`}>
      {icon}
    </motion.span>
  );
}
