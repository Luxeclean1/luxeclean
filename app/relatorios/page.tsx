'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, Download, Loader2 } from 'lucide-react';
import { useData } from '@/lib/data';
import { buildReport, generatedAt, monthName, type ReportPeriod } from '@/lib/report';
import { buildBalance, buildTeamReport, hoursLabel, type TeamPayment } from '@/lib/balance';
import { shiftMonth } from '@/lib/evolution';
import { receivedMonth } from '@/lib/summary';
import { money, todayIn } from '@/lib/schedule';
import { HASH_ROUTER } from '@/lib/route';
import { hasServer } from '@/lib/store';
import { Sheet } from '@/components/ui';

type Team = { state: 'loading' | 'ok' | 'off' | 'error'; payments: TeamPayment[] };
type Kind = 'final' | 'receipts' | 'team';

/** Relatórios: o relatório final (entrada e saída) de um mês por vez, com os PDFs para baixar. */
export default function ReportsPage() {
  const { clients, payments, today, settings, ready, toast } = useData();
  const tz = settings.timezone;
  const cur = settings.default_currency;
  const thisMonth = today.slice(0, 7);
  const [month, setMonth] = useState<string | null>(null);
  const [open, setOpen] = useState<'in' | 'out' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [openAll, setOpenAll] = useState(false);
  const [team, setTeam] = useState<Team>({ state: hasServer ? 'loading' : 'off', payments: [] });
  const selected = month ?? thisMonth;

  const loadTeam = useCallback(async () => {
    if (!hasServer) return;
    try {
      const res = await fetch('/api/saidas', { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const d = await res.json();
      setTeam({ state: d.connected ? 'ok' : 'off', payments: d.payments });
    } catch (e) {
      console.error(e);
      // se já tinha lido antes, continua com o que tem
      setTeam((t) => (t.state === 'ok' ? t : { state: 'error', payments: [] }));
    }
  }, []);

  useEffect(() => {
    loadTeam();
    const onFocus = () => document.visibilityState === 'visible' && loadTeam();
    document.addEventListener('visibilitychange', onFocus);
    return () => document.removeEventListener('visibilitychange', onFocus);
  }, [loadTeam]);

  const hasTeam = team.state === 'ok';
  const b = useMemo(
    () => buildBalance(clients, payments, team.payments, { kind: 'month', month: selected }, today, tz, cur),
    [clients, payments, team.payments, selected, today, tz, cur],
  );

  // do primeiro mês com movimento até hoje
  const firstMonth = useMemo(() => {
    const seen = payments.filter((p) => p.status === 'received').map((p) => receivedMonth(p, tz)).filter(Boolean) as string[];
    const firstClient = clients.map((c) => c.created_at?.slice(0, 7)).filter(Boolean) as string[];
    const paid = team.payments.map((p) => todayIn(tz, new Date(p.paid_at)).slice(0, 7));
    return [...seen, ...firstClient, ...paid].sort()[0] ?? thisMonth;
  }, [clients, payments, team.payments, tz, thisMonth]);

  const months = useMemo(() => {
    const out: string[] = [];
    for (let m = thisMonth; m >= firstMonth && out.length < 120; m = shiftMonth(m, -1)) out.push(m);
    return out;
  }, [thisMonth, firstMonth]);

  async function download(kind: Kind, period: ReportPeriod) {
    if (busy) return;
    const key = keyOf(kind, period);
    setBusy(key);
    try {
      const logo = await fetch(HASH_ROUTER ? 'luxeclean-logo.png' : '/luxeclean-logo.png').then((x) => (x.ok ? x.arrayBuffer() : undefined)).catch(() => undefined);
      const stamp = generatedAt(new Date(), tz);
      let bytes: Uint8Array;
      let name: string;
      if (kind === 'receipts') {
        const r = buildReport(clients, payments, period, today, tz, cur);
        bytes = await (await import('@/lib/reportPdf')).reportPdf(r, stamp, logo);
        name = r.fileName;
      } else if (kind === 'team') {
        const r = buildTeamReport(team.payments, period, today, tz);
        bytes = await (await import('@/lib/balancePdf')).teamPdf(r, stamp, logo);
        name = r.fileName;
      } else {
        const r = buildBalance(clients, payments, team.payments, period, today, tz, cur);
        bytes = await (await import('@/lib/balancePdf')).balancePdf(r, stamp, logo);
        name = r.fileName;
      }
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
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

  if (!ready || team.state === 'loading') return <div className="mx-auto h-72 max-w-2xl animate-pulse rounded-2xl bg-muted/50" />;

  const state = (key: string) => (busy === key ? 'busy' : done === key ? 'done' : 'idle');
  const period: ReportPeriod = { kind: 'month', month: selected };
  const max = Math.max(b.incoming.total, b.outgoing.total, 1);
  const go = (n: number) => {
    setMonth(shiftMonth(selected, n));
    setOpen(null);
  };

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <header className="mb-5">
        <h1 className="font-display text-4xl font-bold tracking-tight">Relatórios</h1>
        <p className="mt-1 text-muted-fg">Quanto entrou, quanto saiu e quanto sobrou.</p>
      </header>

      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <Arrow label="Mês anterior" disabled={selected <= firstMonth} onClick={() => go(-1)}><ChevronLeft size={20} /></Arrow>
          <h2 className="font-display text-lg font-bold">{monthName(selected)}</h2>
          <Arrow label="Próximo mês" disabled={selected >= thisMonth} onClick={() => go(1)}><ChevronRight size={20} /></Arrow>
        </div>

        {hasTeam ? (
          <motion.div key={selected} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-center">
            <p className="text-sm text-muted-fg">{b.left < 0 ? 'Faltou' : 'Sobrou'}</p>
            <p className={`font-display text-5xl font-bold tracking-tight ${b.left < 0 ? 'text-bad' : 'text-ok'}`}>{money(Math.abs(b.left), b.currency)}</p>
            {b.missing && (
              <p className="mx-auto mt-2 max-w-xs rounded-xl bg-warn-soft px-3 py-2 text-xs">
                {b.missing === 'in' ? 'Nenhum recebimento lançado neste mês: falta registrar para o resultado ficar certo.' : 'Nenhum pagamento à equipe registrado no ponto neste mês.'}
              </p>
            )}
          </motion.div>
        ) : (
          <div className="mt-4 rounded-xl bg-accent p-4 text-center text-sm">
            {team.state === 'error' ? 'Não deu para ler o sistema de ponto agora.' : 'O sistema de ponto ainda não está conectado.'}
            {team.state === 'error' && <button onClick={loadTeam} className="ml-2 font-semibold text-primary underline">Tentar de novo</button>}
          </div>
        )}

        <div className="mt-5 space-y-2">
          <Bar
            label="Entrou" icon={<ArrowDownLeft size={16} />} value={b.incoming.total} max={max} cur={b.currency} color="bg-ok" tint="text-ok"
            open={open === 'in'} onToggle={() => setOpen(open === 'in' ? null : 'in')}
            rows={b.incoming.rows.map((r) => ({ key: r.clientId, name: r.name, sub: `${r.count}x`, value: r.total }))}
            empty="Nenhum recebimento neste mês."
          />
          {hasTeam && (
            <Bar
              label="Saiu" icon={<ArrowUpRight size={16} />} value={b.outgoing.total} max={max} cur={b.currency} color="bg-bad" tint="text-bad"
              open={open === 'out'} onToggle={() => setOpen(open === 'out' ? null : 'out')}
              rows={b.outgoing.rows.map((r) => ({ key: r.person, name: r.name, sub: hoursLabel(r.hours), value: r.total }))}
              empty="Nenhum pagamento à equipe neste mês."
            />
          )}
        </div>

        {hasTeam && (
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => download('final', period)}
            disabled={!!busy}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3.5 font-semibold text-primary-fg disabled:opacity-70"
          >
            <DownloadIcon state={state(keyOf('final', period))} /> Baixar relatório final
          </motion.button>
        )}
        <div className={`mt-2 grid gap-2 ${hasTeam ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <Small label="Recebimentos" state={state(keyOf('receipts', period))} onClick={() => download('receipts', period)} />
          {hasTeam && <Small label="Pagamentos equipe" state={state(keyOf('team', period))} onClick={() => download('team', period)} />}
        </div>
      </motion.section>

      <div className="mt-4 space-y-2">
        <Row
          title="Últimos 30 dias"
          sub={hasTeam ? 'Relatório final' : 'Recebimentos'}
          right={state(keyOf(hasTeam ? 'final' : 'receipts', { kind: '30d' })) === 'busy' ? <Loader2 size={20} className="animate-spin" /> : <CalendarRange size={20} />}
          onClick={() => download(hasTeam ? 'final' : 'receipts', { kind: '30d' })}
        />
        <Row title="Todos os meses" sub={`${months.length} ${months.length === 1 ? 'mês' : 'meses'}`} right={<ChevronRight size={20} />} onClick={() => setOpenAll(true)} />
      </div>

      <Sheet open={openAll} onClose={() => setOpenAll(false)} title="Todos os meses">
        <ul className="-mx-1 max-h-[60vh] divide-y divide-line overflow-y-auto">
          {months.map((m) => (
            <li key={m}>
              <button
                onClick={() => {
                  setMonth(m);
                  setOpen(null);
                  setOpenAll(false);
                }}
                className="flex w-full items-center justify-between rounded-xl px-2 py-3 text-left transition hover:bg-accent"
              >
                <span className="font-semibold">{monthName(m)}</span>
                <MonthTotal m={m} hasTeam={hasTeam} clients={clients} payments={payments} team={team.payments} today={today} tz={tz} cur={cur} />
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

const keyOf = (kind: Kind, p: ReportPeriod) => `${kind}:${p.kind === 'month' ? p.month : '30d'}`;

function MonthTotal({ m, hasTeam, clients, payments, team, today, tz, cur }: {
  m: string; hasTeam: boolean; team: TeamPayment[]; today: string; tz: string;
  clients: Parameters<typeof buildBalance>[0]; payments: Parameters<typeof buildBalance>[1]; cur: Parameters<typeof buildReport>[5];
}) {
  const inc = buildReport(clients, payments, { kind: 'month', month: m }, today, tz, cur);
  const left = (Math.round(inc.total * 100) - Math.round(buildTeamReport(team, { kind: 'month', month: m }, today, tz).total * 100)) / 100;
  if (!hasTeam) return <span className="text-sm text-muted-fg">{money(inc.total, inc.currency)}</span>;
  return (
    <span className={`text-sm font-semibold ${left < 0 ? 'text-bad' : 'text-ok'}`}>
      {left < 0 ? 'faltou' : 'sobrou'} {money(Math.abs(left), inc.currency)}
    </span>
  );
}

function Arrow({ children, label, disabled, onClick }: { children: React.ReactNode; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button aria-label={label} onClick={onClick} disabled={disabled} className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-primary transition active:scale-90 disabled:opacity-30">
      {children}
    </button>
  );
}

function Bar({ label, icon, value, max, cur, color, tint, open, onToggle, rows, empty }: {
  label: string; icon: React.ReactNode; value: number; max: number; cur: Parameters<typeof money>[1]; color: string; tint: string;
  open: boolean; onToggle: () => void; rows: { key: string; name: string; sub: string; value: number }[]; empty: string;
}) {
  return (
    <div className="rounded-xl border border-line">
      <button onClick={onToggle} aria-expanded={open} className="w-full p-3 text-left">
        <span className="flex items-center gap-2">
          <span className={tint}>{icon}</span>
          <span className="flex-1 font-semibold">{label}</span>
          <span className="font-display text-lg font-bold">{money(value, cur)}</span>
          <ChevronDown size={16} className={`text-muted-fg transition ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className="mt-2 block h-2 overflow-hidden rounded-full bg-muted">
          <motion.span className={`block h-full rounded-full ${color}`} initial={{ width: 0 }} animate={{ width: `${(value / max) * 100}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.ul initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-3">
            {rows.length === 0 && <li className="pb-3 text-sm text-muted-fg">{empty}</li>}
            {rows.map((r) => (
              <li key={r.key} className="flex items-center gap-2 border-t border-line py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="text-muted-fg">{r.sub}</span>
                <span className="w-24 text-right font-semibold">{money(r.value, cur)}</span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function Small({ label, state, onClick }: { label: string; state: 'idle' | 'busy' | 'done'; onClick: () => void }) {
  return (
    <button onClick={onClick} disabled={state === 'busy'} className="flex items-center justify-center gap-2 rounded-xl border border-line px-3 py-3 text-sm font-semibold transition hover:bg-accent">
      <DownloadIcon state={state} /> {label}
    </button>
  );
}

function Row({ title, sub, right, onClick }: { title: string; sub: string; right: React.ReactNode; onClick: () => void }) {
  return (
    <motion.button whileTap={{ scale: 0.98 }} onClick={onClick} className="flex w-full items-center justify-between rounded-2xl border border-line px-5 py-4 text-left transition hover:bg-accent">
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="text-sm text-muted-fg">{sub}</span>
      </span>
      <span className="text-muted-fg">{right}</span>
    </motion.button>
  );
}

function DownloadIcon({ state }: { state: 'idle' | 'busy' | 'done' }) {
  return state === 'busy' ? <Loader2 size={18} className="animate-spin" /> : state === 'done' ? <Check size={18} strokeWidth={3} /> : <Download size={18} />;
}
