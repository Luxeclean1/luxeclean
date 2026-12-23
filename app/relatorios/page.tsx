'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, ChevronLeft, ChevronRight, Download, FileText, Loader2 } from 'lucide-react';
import { useData } from '@/lib/data';
import { buildReport, generatedAt, monthName, type ReportPeriod } from '@/lib/report';
import { buildBalance, buildTeamReport, hoursLabel, type TeamPayment } from '@/lib/balance';
import { shiftMonth } from '@/lib/evolution';
import { receivedMonth } from '@/lib/summary';
import { endOfMonth, money, todayIn } from '@/lib/schedule';
import { forecast, total } from '@/lib/forecast';
import { HASH_ROUTER } from '@/lib/route';
import { hasServer } from '@/lib/store';
import { Sheet } from '@/components/ui';

type Team = { state: 'loading' | 'ok' | 'off' | 'error'; payments: TeamPayment[] };
type Kind = 'final' | 'receipts' | 'team';

/** Relatórios: a empresa está no positivo ou no negativo, e um botão para cada PDF. */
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
  const [pickFor, setPickFor] = useState<Kind | null>(null); // lista para escolher o que baixar
  const [last30, setLast30] = useState(false);
  const [projected, setProjected] = useState(false);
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
  const period = useMemo<ReportPeriod>(() => (last30 ? { kind: '30d' } : { kind: 'month', month: selected }), [last30, selected]);
  const b = useMemo(() => buildBalance(clients, payments, team.payments, period, today, tz, cur), [clients, payments, team.payments, period, today, tz, cur]);
  // o que os clientes ainda devem até o fim deste mês (atrasados incluídos)
  const pending = useMemo(() => {
    const end = endOfMonth(today);
    return total(forecast(clients, payments, today, 31).filter((e) => e.date <= end && e.currency === 'GBP'));
  }, [clients, payments, today]);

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
  const canProject = hasTeam && !last30 && selected === thisMonth && pending > 0;
  const projecting = canProject && projected;
  const inValue = projecting ? Math.round((b.incoming.total + pending) * 100) / 100 : b.incoming.total;
  const pick = (m: string) => {
    setMonth(m);
    setLast30(false);
    setOpen(null);
    setOpenAll(false);
  };
  const detail =
    open === 'in'
      ? { rows: b.incoming.rows.map((r) => ({ key: r.clientId, name: r.name, sub: `${r.count}x`, value: r.total })), empty: 'Nenhum recebimento neste período.' }
      : open === 'out'
        ? { rows: b.outgoing.rows.map((r) => ({ key: r.person, name: r.name, sub: hoursLabel(r.hours), value: r.total })), empty: 'Nenhum pagamento à equipe neste período.' }
        : null;

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <h1 className="mb-4 font-display text-4xl font-bold tracking-tight">Relatórios</h1>

      {/* período */}
      <div className="flex items-center gap-2">
        <div className="flex flex-1 items-center justify-between rounded-full border border-line p-1">
          <Arrow label="Mês anterior" disabled={!last30 && selected <= firstMonth} onClick={() => pick(shiftMonth(selected, -1))}><ChevronLeft size={18} /></Arrow>
          <button onClick={() => setOpenAll(true)} className="flex items-center gap-1 font-display font-bold">
            {last30 ? 'Últimos 30 dias' : monthName(selected)} <ChevronDown size={15} className="text-muted-fg" />
          </button>
          <Arrow label="Próximo mês" disabled={!last30 && selected >= thisMonth} onClick={() => pick(shiftMonth(selected, 1))}><ChevronRight size={18} /></Arrow>
        </div>
        <button
          onClick={() => {
            setLast30(!last30);
            setOpen(null);
          }}
          aria-pressed={last30}
          className={`h-12 shrink-0 rounded-full px-4 text-sm font-bold transition ${last30 ? 'bg-primary text-primary-fg' : 'border border-line'}`}
        >
          30 dias
        </button>
      </div>

      {hasTeam ? (
        <Verdict
          inValue={inValue}
          outValue={b.outgoing.total}
          cur={b.currency}
          projecting={projecting}
          canProject={canProject}
          pending={pending}
          onProject={setProjected}
        />
      ) : (
        <div className="mt-3 rounded-3xl bg-accent p-5 text-center text-sm">
          {team.state === 'error' ? 'Não deu para ler o sistema de ponto agora.' : 'O sistema de ponto ainda não está conectado.'}
          {team.state === 'error' && <button onClick={loadTeam} className="ml-2 font-semibold text-primary underline">Tentar de novo</button>}
        </div>
      )}

      {/* um cartão para cada lado, cada um com o seu botão */}
      <div className={`mt-3 grid gap-3 ${hasTeam ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <Side
          title="Entradas" hint="Clientes" icon={<ArrowDownLeft size={18} />} value={b.incoming.total} cur={b.currency}
          tint="text-ok" soft="bg-ok-soft" solid="bg-ok" open={open === 'in'} onToggle={() => setOpen(open === 'in' ? null : 'in')}
          button="Relatórios de entradas" onPick={() => setPickFor('receipts')}
        />
        {hasTeam && (
          <Side
            title="Saídas" hint="Equipe" icon={<ArrowUpRight size={18} />} value={b.outgoing.total} cur={b.currency}
            tint="text-bad" soft="bg-bad-soft" solid="bg-bad" open={open === 'out'} onToggle={() => setOpen(open === 'out' ? null : 'out')}
            button="Relatórios de saídas" onPick={() => setPickFor('team')}
          />
        )}
      </div>

      <AnimatePresence initial={false}>
        {detail && (
          <motion.ul key={open} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <li className="h-3" />
            {detail.rows.length === 0 && <li className="card rounded-2xl p-4 text-center text-sm text-muted-fg">{detail.empty}</li>}
            {detail.rows.map((r) => (
              <li key={r.key} className="flex items-center gap-2 border-b border-line px-2 py-2.5 text-sm last:border-0">
                <span className="min-w-0 flex-1 truncate">{r.name}</span>
                <span className="text-muted-fg">{r.sub}</span>
                <span className="w-24 text-right font-semibold">{money(r.value, b.currency)}</span>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>

      {hasTeam && (
        <motion.button
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setPickFor('final')}
          className="mt-4 flex w-full items-center gap-4 rounded-3xl bg-primary p-4 text-left text-primary-fg shadow-soft"
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15"><FileText size={22} /></span>
          <span className="flex-1">
            <span className="block font-display text-lg font-bold">Relatório final</span>
            <span className="block text-sm text-primary-fg/75">Escolha o mês para baixar</span>
          </span>
          <ChevronRight size={22} className="shrink-0" />
        </motion.button>
      )}

      <Sheet open={pickFor !== null} onClose={() => setPickFor(null)} title={pickFor ? TITLES[pickFor] : ''}>
        {pickFor && (
          <ul className="-mx-1 max-h-[60vh] divide-y divide-line overflow-y-auto">
            {[...months.map((m) => ({ kind: 'month', month: m }) as ReportPeriod), { kind: '30d' } as ReportPeriod].map((p) => {
              const label = p.kind === 'month' ? monthName(p.month) : 'Últimos 30 dias';
              const key = keyOf(pickFor, p);
              return (
                <li key={key} className="flex items-center gap-3 px-2 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{label}</span>
                    <PeriodTotal kind={pickFor} period={p} clients={clients} payments={payments} team={team.payments} today={today} tz={tz} cur={cur} hasTeam={hasTeam} />
                  </span>
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    onClick={() => download(pickFor, p)}
                    disabled={!!busy}
                    aria-label={`Baixar ${label}`}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${state(key) === 'done' ? 'bg-ok text-onstatus' : 'bg-accent text-primary'}`}
                  >
                    <DownloadIcon state={state(key)} />
                  </motion.button>
                </li>
              );
            })}
          </ul>
        )}
      </Sheet>

      <Sheet open={openAll} onClose={() => setOpenAll(false)} title="Todos os meses">
        <ul className="-mx-1 max-h-[60vh] divide-y divide-line overflow-y-auto">
          {months.map((m) => (
            <li key={m}>
              <button onClick={() => pick(m)} className="flex w-full items-center justify-between rounded-xl px-2 py-3 text-left transition hover:bg-accent">
                <span className="font-semibold">{monthName(m)}</span>
                <PeriodTotal kind={hasTeam ? 'final' : 'receipts'} period={{ kind: 'month', month: m }} hasTeam={hasTeam} clients={clients} payments={payments} team={team.payments} today={today} tz={tz} cur={cur} />
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}

/** O veredito: positivo ou negativo, num medidor com ponteiro. */
function Verdict({ inValue, outValue, cur, projecting, canProject, pending, onProject }: {
  inValue: number; outValue: number; cur: Parameters<typeof money>[1]; projecting: boolean; canProject: boolean; pending: number; onProject: (v: boolean) => void;
}) {
  const left = (Math.round(inValue * 100) - Math.round(outValue * 100)) / 100;
  // sem entradas lançadas não dá para afirmar que deu prejuízo
  const noIncome = inValue === 0 && outValue > 0;
  const kind = noIncome ? 'wait' : left > 0 ? 'up' : left < 0 ? 'down' : 'even';
  const look = {
    up: { bg: 'bg-ok-soft', text: 'text-ok', label: projecting ? 'Vai ficar no positivo' : 'No positivo' },
    down: { bg: 'bg-bad-soft', text: 'text-bad', label: projecting ? 'Vai ficar no negativo' : 'No negativo' },
    even: { bg: 'bg-accent', text: 'text-muted-fg', label: inValue === 0 ? 'Sem movimento' : 'No zero a zero' },
    wait: { bg: 'bg-warn-soft', text: 'text-warn', label: 'Faltam as entradas' },
  }[kind];
  const max = Math.max(inValue, outValue);
  const angle = noIncome || !max ? 0 : (left / max) * 90;
  const phrase = noIncome
    ? `A equipe recebeu ${money(outValue, cur)}. Registre os recebimentos para ver o resultado.`
    : left < 0
      ? `Faltam ${money(-left, cur)} para empatar.`
      : left > 0 && outValue > 0
        ? `De cada £1 ${projecting ? 'que entrar, sobram' : 'que entrou, sobraram'} ${Math.round((left / inValue) * 100)}p.`
        : left > 0
          ? 'Nenhum pagamento à equipe neste período.'
          : '';

  return (
    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`mt-3 rounded-3xl p-5 text-center transition-colors duration-500 ${look.bg}`}>
      {canProject && (
        <div className="mx-auto mb-3 inline-flex rounded-full bg-card p-1 text-xs font-bold shadow-soft">
          {([[false, 'Hoje'], [true, 'Se todos pagarem']] as const).map(([v, label]) => (
            <button key={label} onClick={() => onProject(v)} aria-pressed={projecting === v} className="relative rounded-full px-4 py-2">
              {projecting === v && <motion.span layoutId="proj" className="absolute inset-0 rounded-full bg-primary" />}
              <span className={`relative ${projecting === v ? 'text-primary-fg' : 'text-muted-fg'}`}>{label}</span>
            </button>
          ))}
        </div>
      )}

      <svg viewBox="0 0 200 112" className="mx-auto block w-full max-w-[280px]" role="img" aria-label={look.label}>
        <path d="M 20 100 A 80 80 0 0 1 98 20" fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-bad" opacity={kind === 'down' ? 1 : 0.25} />
        <path d="M 102 20 A 80 80 0 0 1 180 100" fill="none" strokeWidth="16" strokeLinecap="round" className="stroke-ok" opacity={kind === 'up' ? 1 : 0.25} />
        <motion.g initial={{ rotate: 0 }} animate={{ rotate: angle }} transition={{ type: 'spring', stiffness: 60, damping: 11 }} style={{ originX: '100px', originY: '100px', transformBox: 'view-box' }}>
          <path d="M 96 100 L 100 34 L 104 100 Z" className="fill-fg" />
        </motion.g>
        <circle cx="100" cy="100" r="8" className="fill-fg" />
      </svg>
      <div className="mx-auto flex max-w-[280px] justify-between text-[11px] font-bold uppercase tracking-wider">
        <span className="text-bad">Negativo</span>
        <span className="text-ok">Positivo</span>
      </div>

      <motion.div key={`${kind}${left}`} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} className="mt-3">
        <p className={`text-sm font-bold uppercase tracking-wider ${look.text}`}>{look.label}</p>
        {!noIncome && (
          <p className={`font-display text-5xl font-bold tracking-tight ${look.text}`}>
            {left > 0 ? '+' : left < 0 ? '−' : ''}{money(Math.abs(left), cur)}
          </p>
        )}
        {phrase && <p className="mx-auto mt-1 max-w-xs text-sm">{phrase}</p>}
        {projecting && <p className="mt-1 text-xs text-muted-fg">Conta {money(pending, cur)} que ainda falta receber. Da equipe, só o que já foi pago.</p>}
      </motion.div>
    </motion.section>
  );
}

function Side({ title, hint, icon, value, cur, tint, soft, solid, open, onToggle, button, onPick }: {
  title: string; hint: string; icon: React.ReactNode; value: number; cur: Parameters<typeof money>[1]; tint: string; soft: string; solid: string;
  open: boolean; onToggle: () => void; button: string; onPick: () => void;
}) {
  return (
    <div className="card flex flex-col rounded-3xl p-3 shadow-soft">
      <button onClick={onToggle} aria-expanded={open} className="rounded-2xl p-1 text-left">
        <span className="flex items-center gap-2">
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${soft} ${tint}`}>{icon}</span>
          <span className="leading-tight">
            <span className="block font-bold">{title}</span>
            <span className="block text-xs text-muted-fg">{hint}</span>
          </span>
          <ChevronDown size={16} className={`ml-auto text-muted-fg transition ${open ? 'rotate-180' : ''}`} />
        </span>
        <span className={`mt-3 block font-display text-2xl font-bold ${tint}`}>{money(value, cur)}</span>
      </button>
      <motion.button
        whileTap={{ scale: 0.96 }}
        onClick={onPick}
        aria-label={button}
        className={`mt-3 flex items-center justify-center gap-2 rounded-2xl px-2 py-3 text-sm font-bold text-onstatus ${solid}`}
      >
        Escolher mês <ChevronRight size={16} />
      </motion.button>
    </div>
  );
}

const keyOf = (kind: Kind, p: ReportPeriod) => `${kind}:${p.kind === 'month' ? p.month : '30d'}`;

const TITLES: Record<Kind, string> = { receipts: 'Baixar entradas', team: 'Baixar saídas', final: 'Baixar relatório final' };

function PeriodTotal({ kind, period, hasTeam, clients, payments, team, today, tz, cur }: {
  kind: Kind; period: ReportPeriod; hasTeam: boolean; team: TeamPayment[]; today: string; tz: string;
  clients: Parameters<typeof buildBalance>[0]; payments: Parameters<typeof buildBalance>[1]; cur: Parameters<typeof buildReport>[5];
}) {
  const inc = buildReport(clients, payments, period, today, tz, cur).total;
  const out = hasTeam ? buildTeamReport(team, period, today, tz).total : 0;
  if (kind === 'receipts') return <span className="block text-sm text-muted-fg">{money(inc, 'GBP')}</span>;
  if (kind === 'team') return <span className="block text-sm text-muted-fg">{money(out, 'GBP')}</span>;
  if (inc === 0 && out > 0) return <span className="block text-sm text-warn">faltam as entradas</span>;
  const left = (Math.round(inc * 100) - Math.round(out * 100)) / 100;
  return (
    <span className={`block text-sm font-semibold ${left < 0 ? 'text-bad' : 'text-ok'}`}>
      {left < 0 ? 'faltou' : 'sobrou'} {money(Math.abs(left), 'GBP')}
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

function DownloadIcon({ state }: { state: 'idle' | 'busy' | 'done' }) {
  return state === 'busy' ? <Loader2 size={18} className="animate-spin" /> : state === 'done' ? <Check size={18} strokeWidth={3} /> : <Download size={18} />;
}
