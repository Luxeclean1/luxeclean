'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, History, Search, X } from 'lucide-react';
import { useData } from '@/lib/data';
import { groupByClient, groupByMonth, matchesName, receivedEntries, type Entry } from '@/lib/history';
import { capitalize, moneyTotals } from '@/lib/schedule';
import { shiftMonth } from '@/lib/evolution';
import type { Client, Currency } from '@/lib/types';
import { Avatar, EmptyState } from '@/components/ui';

/** Quantas linhas aparecem antes do "Ver mais". */
const ROWS = 8;
const CLIENT_MONTHS = 3;

const utc = (d: string) => new Date(`${d}T00:00:00Z`);
const dayLabel = (d: string) =>
  `${utc(d).toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '')}, ${dayMonth(d)}`;
const dayMonth = (d: string) =>
  `${Number(d.slice(8, 10))} ${utc(d).toLocaleDateString('pt-BR', { month: 'short', timeZone: 'UTC' }).replace('.', '')}`;
const monthLabel = (ym: string) => {
  const name = utc(`${ym}-01`).toLocaleDateString('pt-BR', { month: 'long', timeZone: 'UTC' });
  return `${capitalize(name)} ${ym.slice(0, 4)}`;
};
const total = (es: Entry[], cur: Currency) => moneyTotals(es.map((e) => e.payment), cur);
const times = (n: number) => `${n} ${n === 1 ? 'pagamento' : 'pagamentos'}`;
const nameOf = (c: Client | null) => c?.name ?? 'Cliente removido';

export default function HistoryPage() {
  const { payments, clientById, today, settings, ready } = useData();
  const cur = settings.default_currency;
  const thisMonth = today.slice(0, 7);
  // null = mês atual, para acompanhar a virada do mês com o app aberto
  const [picked, setPicked] = useState<string | null>(null);
  const [monthsOpen, setMonthsOpen] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);

  const entries = useMemo(() => receivedEntries(payments, settings.timezone), [payments, settings.timezone]);
  const months = useMemo(() => groupByMonth(entries), [entries]);
  const month = picked ?? thisMonth;
  const monthEntries = useMemo(() => months.find((m) => m.month === month)?.entries ?? [], [months, month]);
  const searching = q.trim() !== '';
  const groups = useMemo(() => groupByClient(searching ? entries : monthEntries, clientById), [searching, entries, monthEntries, clientById]);
  const found = searching ? groups.filter((g) => matchesName(nameOf(g.client), q)) : groups;

  if (!ready) return null;

  const oldest = months.at(-1)?.month ?? thisMonth;
  const goMonth = (m: string) => {
    setPicked(m === thisMonth ? null : m);
    setMonthsOpen(false);
    setOpen(null);
    setAll(false);
  };
  const showClient = (id: string) => {
    setFocus(id);
    window.scrollTo({ top: 0 });
  };

  if (focus) {
    return (
      <ClientHistory
        key={focus}
        client={clientById.get(focus) ?? null}
        entries={entries.filter((e) => e.payment.client_id === focus)}
        cur={cur}
        onBack={() => setFocus(null)}
      />
    );
  }

  const visible = all ? found : found.slice(0, ROWS);

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-3xl font-bold">Histórico</h1>

      {entries.length === 0 ? (
        <EmptyState icon={<History size={36} />} title="Nenhum recebimento ainda" text="Quando você marcar um pagamento como recebido, ele aparece aqui sozinho." />
      ) : (
        <>
          <div className="relative mb-4">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-fg" />
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setAll(false); }}
              placeholder="Procurar cliente"
              aria-label="Procurar cliente"
              className="input !rounded-full !pl-11 !pr-12"
            />
            {q && (
              <button onClick={() => setQ('')} aria-label="Limpar busca" className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-muted-fg hover:text-fg">
                <X size={18} />
              </button>
            )}
          </div>

          {!searching && (
            <div className="mb-3">
              <div className="flex items-center justify-between gap-1">
                <Arrow label="Mês anterior" disabled={month <= oldest} onClick={() => goMonth(shiftMonth(month, -1))}><ChevronLeft size={22} /></Arrow>
                <button onClick={() => setMonthsOpen((v) => !v)} aria-expanded={monthsOpen} className="flex min-h-[52px] flex-1 flex-col items-center justify-center rounded-2xl px-2 transition hover:bg-card/60">
                  <span className="flex items-center gap-1 font-display text-lg font-bold">
                    {monthLabel(month)}
                    <ChevronDown size={18} className={`text-muted-fg transition ${monthsOpen ? 'rotate-180' : ''}`} />
                  </span>
                  <span className="text-sm text-muted-fg">Recebido <b className="tabular-nums text-fg">{total(monthEntries, cur)}</b></span>
                </button>
                <Arrow label="Próximo mês" disabled={month >= thisMonth} onClick={() => goMonth(shiftMonth(month, 1))}><ChevronRight size={22} /></Arrow>
              </div>
              <Fold open={monthsOpen}>
                <ul className="mt-2 max-h-72 overflow-y-auto rounded-2xl bg-card p-1.5 ring-1 ring-line">
                  {months.map((m) => (
                    <li key={m.month}>
                      <button onClick={() => goMonth(m.month)} aria-current={m.month === month} className={`flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl px-3 text-left text-sm transition hover:bg-accent ${m.month === month ? 'bg-accent font-bold' : ''}`}>
                        <span>{monthLabel(m.month)}</span>
                        <span className="tabular-nums">{total(m.entries, cur)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Fold>
            </div>
          )}

          {found.length === 0 ? (
            <p className="px-4 py-10 text-center text-muted-fg">
              {searching ? `Nenhum recebimento de "${q.trim()}".` : month === thisMonth ? 'Nada recebido neste mês ainda.' : 'Nada recebido neste mês.'}
            </p>
          ) : (
            <motion.ul key={searching ? 'busca' : month} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="card divide-y divide-line overflow-hidden">
              {visible.map((g) => {
                const isOpen = !searching && open === g.clientId;
                return (
                  <li key={g.clientId}>
                    <button
                      onClick={() => (searching ? showClient(g.clientId) : setOpen(isOpen ? null : g.clientId))}
                      aria-expanded={searching ? undefined : isOpen}
                      className="flex min-h-[68px] w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-accent"
                    >
                      <Avatar name={nameOf(g.client)} color={g.client?.color ?? '#3F5F5C'} size={40} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-bold">{nameOf(g.client)}</span>
                        <span className="block text-sm text-muted-fg">{g.entries.length > 1 ? 'Último: ' : 'Pagou '}{dayLabel(g.entries[0].day)}</span>
                      </span>
                      {!searching && <span className="font-display font-bold tabular-nums">{total(g.entries, cur)}</span>}
                      {searching ? <ChevronRight size={18} className="shrink-0 text-muted-fg" /> : <ChevronDown size={18} className={`shrink-0 text-muted-fg transition ${isOpen ? 'rotate-180' : ''}`} />}
                    </button>
                    <Fold open={isOpen}>
                      <div className="bg-accent px-4 pb-2 pt-1">
                        <EntryList entries={g.entries} cur={cur} />
                        <button onClick={() => showClient(g.clientId)} className="flex min-h-[44px] items-center gap-1 text-sm font-bold text-primary">
                          Ver todos os meses <ChevronRight size={16} />
                        </button>
                      </div>
                    </Fold>
                  </li>
                );
              })}
            </motion.ul>
          )}
          {!all && found.length > ROWS && <More onClick={() => setAll(true)}>Ver mais {found.length - ROWS} {found.length - ROWS === 1 ? 'cliente' : 'clientes'}</More>}
        </>
      )}
    </div>
  );
}

/** Tudo o que um cliente já pagou, separado por mês; só um mês aberto por vez. */
function ClientHistory({ client, entries, cur, onBack }: { client: Client | null; entries: Entry[]; cur: Currency; onBack: () => void }) {
  const months = groupByMonth(entries);
  const [open, setOpen] = useState<string | null>(months[0]?.month ?? null);
  const [all, setAll] = useState(false);
  return (
    <div className="mx-auto max-w-2xl">
      <button onClick={onBack} className="-ml-2 mb-2 flex min-h-[44px] items-center gap-1 px-2 text-sm font-bold text-primary"><ChevronLeft size={18} /> Histórico</button>
      <div className="mb-5 flex items-center gap-3">
        <Avatar name={nameOf(client)} color={client?.color ?? '#3F5F5C'} size={52} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{nameOf(client)}</h1>
          <p className="text-sm text-muted-fg">{times(entries.length)}, <b className="tabular-nums text-fg">{total(entries, cur)}</b> no total</p>
        </div>
      </div>
      {months.length === 0 ? (
        <p className="py-10 text-center text-muted-fg">Nenhum recebimento.</p>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {(all ? months : months.slice(0, CLIENT_MONTHS)).map((m) => {
            const isOpen = open === m.month;
            return (
              <li key={m.month}>
                <button onClick={() => setOpen(isOpen ? null : m.month)} aria-expanded={isOpen} className="flex min-h-[56px] w-full items-center gap-3 px-4 text-left transition hover:bg-accent">
                  <span className="flex-1 font-bold">{monthLabel(m.month)}</span>
                  <span className="font-display font-bold tabular-nums">{total(m.entries, cur)}</span>
                  <ChevronDown size={18} className={`shrink-0 text-muted-fg transition ${isOpen ? 'rotate-180' : ''}`} />
                </button>
                <Fold open={isOpen}>
                  <div className="bg-accent px-4 py-1"><EntryList entries={m.entries} cur={cur} /></div>
                </Fold>
              </li>
            );
          })}
        </ul>
      )}
      {!all && months.length > CLIENT_MONTHS && <More onClick={() => setAll(true)}>Ver meses anteriores</More>}
    </div>
  );
}

/** Data à esquerda, valor à direita. O atraso só aparece quando houve. */
function EntryList({ entries, cur }: { entries: Entry[]; cur: Currency }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul>
        {(all ? entries : entries.slice(0, ROWS)).map((e) => (
          <li key={e.id} className="flex min-h-[40px] items-center justify-between gap-3 text-sm">
            <span>
              {dayLabel(e.day)}
              {e.lateDays > 0 && <span className="ml-2 text-muted-fg">{e.lateDays} {e.lateDays === 1 ? 'dia' : 'dias'} de atraso</span>}
            </span>
            <span className="font-bold tabular-nums">{total([e], cur)}</span>
          </li>
        ))}
      </ul>
      {!all && entries.length > ROWS && (
        <button onClick={() => setAll(true)} className="min-h-[44px] text-sm font-bold text-primary">Mais {entries.length - ROWS} {entries.length - ROWS === 1 ? 'data' : 'datas'}</button>
      )}
    </>
  );
}

function Fold({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Arrow({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={label} className="flex h-12 w-12 items-center justify-center rounded-full transition hover:bg-card disabled:opacity-25">
      {children}
    </button>
  );
}

function More({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button onClick={onClick} className="mx-auto mt-3 flex min-h-[44px] items-center px-4 text-sm font-bold text-primary">{children}</button>;
}
