'use client';

import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, Pause, Pencil, Play, Plus, Search, Trash2, Users, X } from 'lucide-react';
import { useData } from '@/lib/data';
import { bucketOf, dateBR, diffDays, effectiveDate, freqLabel, money, relativeLabel, todayIn } from '@/lib/schedule';
import type { Client } from '@/lib/types';
import { chargeLink } from '@/lib/whatsapp/link';
import { ClientFormSheet } from '@/components/ClientForm';
import { Avatar, ConfirmSheet, EmptyState } from '@/components/ui';

type Filter = 'active' | 'paused';
const spring = { type: 'spring', stiffness: 320, damping: 30 } as const;
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export default function ClientsPage() {
  const { clients, payments, setPaused, removeClient, today, ready, settings } = useData();
  const [filter, setFilter] = useState<Filter>('active');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const [dir, setDir] = useState(1);
  const [editing, setEditing] = useState<Client | undefined>();
  const [formOpen, setFormOpen] = useState(false);
  const [deleting, setDeleting] = useState<Client | undefined>();
  const rail = useRef<HTMLDivElement>(null);

  const counts = { active: clients.filter((c) => c.status === 'active').length, paused: clients.filter((c) => c.status === 'paused').length };
  const list = useMemo(
    () =>
      clients
        .filter((c) => c.status === filter && (!q.trim() || norm(c.name).includes(norm(q.trim()))))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [clients, filter, q],
  );

  // mantém um cliente escolhido sempre que a lista tem alguém
  useEffect(() => {
    if (!list.length) return setSelId(null);
    if (!selId || !list.some((c) => c.id === selId)) setSelId(list[0].id);
  }, [list, selId]);

  const idx = list.findIndex((c) => c.id === selId);
  const sel = idx >= 0 ? list[idx] : null;

  const go = (i: number) => {
    if (!list.length) return;
    const n = (i + list.length) % list.length;
    setDir(n > idx || (idx === list.length - 1 && n === 0) ? 1 : -1);
    setSelId(list[n].id);
  };

  // leva o avatar escolhido para o meio da faixa
  useEffect(() => {
    rail.current?.querySelector<HTMLElement>(`[data-id="${selId}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [selId]);

  if (!ready) return null;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Clientes</h1>
        <div className="flex items-center gap-2">
          <motion.div layout className="flex items-center overflow-hidden rounded-full bg-card ring-1 ring-line">
            <AnimatePresence initial={false}>
              {searching && (
                <motion.input
                  key="q"
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Buscar"
                  aria-label="Buscar cliente"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 150, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  className="bg-transparent pl-4 text-sm outline-none"
                />
              )}
            </AnimatePresence>
            <button
              onClick={() => { if (searching) setQ(''); setSearching((v) => !v); }}
              className="flex h-10 w-10 items-center justify-center text-muted-fg transition hover:text-fg"
              aria-label={searching ? 'Fechar busca' : 'Buscar cliente'}
            >
              {searching ? <X size={18} /> : <Search size={18} />}
            </button>
          </motion.div>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => { setEditing(undefined); setFormOpen(true); }}
            className="flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-primary-fg shadow-glow"
          >
            <Plus size={17} strokeWidth={3} /> Novo
          </motion.button>
        </div>
      </div>

      {/* ativos / pausados */}
      <div className="mb-4 inline-flex rounded-full bg-muted p-1">
        {(['active', 'paused'] as Filter[]).map((f) => (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className="relative rounded-full px-4 py-1.5 text-sm font-bold">
            {filter === f && <motion.span layoutId="cl-filter" className="absolute inset-0 rounded-full bg-card shadow-soft" transition={spring} />}
            <span className={`relative ${filter === f ? 'text-fg' : 'text-muted-fg'}`}>
              {f === 'active' ? 'Ativos' : 'Pausados'} <span className="tabular-nums opacity-60">{counts[f]}</span>
            </span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={<Users size={36} />}
          title={q ? 'Nenhum cliente com esse nome' : filter === 'paused' ? 'Nenhum cliente pausado' : 'Cadastre seu primeiro cliente'}
          text={q ? 'Tente outro nome.' : filter === 'paused' ? 'Clientes pausados aparecem aqui.' : 'Leva menos de um minuto.'}
        />
      ) : (
        <>
          {/* faixa de clientes: role para o lado e toque */}
          <div className="relative -mx-4 mb-5">
            <div ref={rail} className="flex snap-x gap-3 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {list.map((c, i) => {
                const active = c.id === selId;
                return (
                  <motion.button
                    key={c.id}
                    data-id={c.id}
                    onClick={() => go(i)}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: i * 0.03 } }}
                    whileTap={{ scale: 0.92 }}
                    className="flex w-[68px] shrink-0 snap-center flex-col items-center gap-1.5"
                    aria-pressed={active}
                    aria-label={c.name}
                  >
                    <motion.span animate={{ scale: active ? 1.12 : 1, opacity: active ? 1 : 0.6 }} transition={spring} className="relative rounded-[30%]">
                      <Avatar name={c.name} color={c.color} size={52} />
                      {active && <motion.span layoutId="cl-ring" className="absolute -inset-1 rounded-[34%] border-2" style={{ borderColor: c.color }} transition={spring} />}
                    </motion.span>
                    <span className={`w-full truncate text-center text-[11px] font-bold ${active ? 'text-fg' : 'text-muted-fg'}`}>{c.name.split(' ')[0]}</span>
                  </motion.button>
                );
              })}
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-bg to-transparent" />
          </div>

          {/* ficha do cliente: arraste para o lado para trocar */}
          {sel && (
            <div className="relative">
              <AnimatePresence mode="popLayout" custom={dir} initial={false}>
                <motion.div
                  key={sel.id}
                  custom={dir}
                  variants={{
                    enter: (d: number) => ({ x: d * 60, opacity: 0, scale: 0.97 }),
                    center: { x: 0, opacity: 1, scale: 1 },
                    exit: (d: number) => ({ x: d * -60, opacity: 0, scale: 0.97 }),
                  }}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={spring}
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.25}
                  onDragEnd={(_e, info: PanInfo) => {
                    if (info.offset.x < -70) go(idx + 1);
                    else if (info.offset.x > 70) go(idx - 1);
                  }}
                  className="cursor-grab active:cursor-grabbing"
                >
                  <Profile
                    c={sel}
                    payments={payments.filter((p) => p.client_id === sel.id)}
                    today={today}
                    tz={settings.timezone}
                    onEdit={() => { setEditing(sel); setFormOpen(true); }}
                    onPause={() => setPaused(sel.id, sel.status !== 'paused')}
                    onDelete={() => setDeleting(sel)}
                  />
                </motion.div>
              </AnimatePresence>
              {list.length > 1 && (
                <div className="mt-3 flex items-center justify-center gap-3">
                  <button onClick={() => go(idx - 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-muted-fg ring-1 ring-line transition hover:text-fg active:scale-90" aria-label="Cliente anterior"><ChevronLeft size={18} /></button>
                  <span className="text-xs font-bold tabular-nums text-muted-fg">{idx + 1} / {list.length}</span>
                  <button onClick={() => go(idx + 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-card text-muted-fg ring-1 ring-line transition hover:text-fg active:scale-90" aria-label="Próximo cliente"><ChevronRight size={18} /></button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <ClientFormSheet open={formOpen} onClose={() => setFormOpen(false)} client={editing} />
      <ConfirmSheet
        open={!!deleting}
        title="Excluir cliente?"
        text={`${deleting?.name ?? ''} e todo o histórico de pagamentos dele serão apagados. Não dá para desfazer. Se for só uma pausa, use o botão de pausar.`}
        confirmLabel="Excluir"
        onConfirm={() => deleting && removeClient(deleting.id)}
        onClose={() => setDeleting(undefined)}
      />
    </div>
  );
}

function Profile({ c, payments, today, tz, onEdit, onPause, onDelete }: {
  c: Client; payments: ReturnType<typeof useData>['payments']; today: string; tz: string; onEdit: () => void; onPause: () => void; onDelete: () => void;
}) {
  const received = payments.filter((p) => p.status === 'received').sort((a, b) => (b.received_at ?? '').localeCompare(a.received_at ?? ''));
  const open = payments.filter((p) => p.status !== 'received').sort((a, b) => effectiveDate(a).localeCompare(effectiveDate(b)))[0];
  const totalRec = Math.round(received.reduce((a, p) => a + p.amount, 0) * 100) / 100;
  const late = open && c.status === 'active' && bucketOf(open, today) === 'late';
  const next = open ? effectiveDate(open) : c.next_due_date;
  const link = open ? chargeLink(c, open) : null;
  const last = received[0];
  const onTime = received.length ? Math.round((received.filter((p) => p.received_at && todayIn(tz, new Date(p.received_at)) <= p.due_date).length / received.length) * 100) : null;

  return (
    <div className="card overflow-hidden">
      {/* topo com a cor do cliente */}
      <div className="relative px-5 pb-5 pt-6" style={{ background: `linear-gradient(135deg, ${c.color}22, transparent 70%)` }}>
        <div className="flex items-center gap-4">
          <Avatar name={c.name} color={c.color} size={64} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl font-bold">{c.name}</p>
            <p className="text-sm text-muted-fg">{freqLabel(c)} · {money(c.amount, c.currency)}</p>
            <span className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
              c.status === 'paused' ? 'bg-muted text-muted-fg' : late ? 'bg-bad-soft text-bad' : 'bg-ok-soft text-ok'
            }`}>
              <motion.span className="h-1.5 w-1.5 rounded-full bg-current" animate={late ? { opacity: [1, 0.2, 1] } : {}} transition={{ duration: 1.4, repeat: Infinity }} />
              {c.status === 'paused' ? 'Pausado' : late ? `Atrasado há ${diffDays(today, next)} ${diffDays(today, next) === 1 ? 'dia' : 'dias'}` : 'Em dia'}
            </span>
          </div>
        </div>
      </div>

      {/* números */}
      <div className="grid grid-cols-3 divide-x divide-line border-y border-line">
        <Stat label="Próximo" value={c.status === 'paused' ? '—' : dateBR(next)} sub={c.status === 'paused' ? 'pausado' : relativeLabel(next, today)} />
        <Stat label="Recebido" value={money(totalRec, c.currency).replace('.00', '')} sub={`${received.length} ${received.length === 1 ? 'pagamento' : 'pagamentos'}`} />
        <Stat label="Pontualidade" value={onTime === null ? '—' : `${onTime}%`} sub={last ? `último ${dateBR(last.due_date)}` : 'sem pagamentos'} />
      </div>

      {/* últimos pagamentos, em bolinhas */}
      {received.length > 0 && (
        <div className="px-5 pt-4">
          <p className="mb-2 text-xs font-bold text-muted-fg">Últimos pagamentos</p>
          <div className="flex flex-wrap gap-1.5">
            {received.slice(0, 12).reverse().map((p, i) => (
              <motion.span
                key={p.id}
                title={`${dateBR(p.due_date)} · ${money(p.amount, p.currency)}`}
                className="h-3 w-3 rounded-full"
                style={{ background: c.color }}
                initial={{ scale: 0 }}
                animate={{ scale: 1, transition: { delay: 0.1 + i * 0.03 } }}
              />
            ))}
          </div>
        </div>
      )}

      {c.notes && <p className="px-5 pt-4 text-sm text-muted-fg">{c.notes}</p>}

      {/* ações */}
      <div className="grid grid-cols-4 gap-2 p-5">
        <Action label="Editar" onClick={onEdit}><Pencil size={18} /></Action>
        <Action label={c.status === 'paused' ? 'Reativar' : 'Pausar'} onClick={onPause}>{c.status === 'paused' ? <Play size={18} /> : <Pause size={18} />}</Action>
        {link ? (
          <motion.a whileTap={{ scale: 0.9 }} href={link} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-1 rounded-2xl bg-accent py-3 text-xs font-bold text-primary transition hover:bg-muted">
            <MessageCircle size={18} /> Cobrar
          </motion.a>
        ) : (
          <span className="flex flex-col items-center gap-1 rounded-2xl bg-accent py-3 text-xs font-bold text-muted-fg/50" title="Sem WhatsApp cadastrado"><MessageCircle size={18} /> Cobrar</span>
        )}
        <Action label="Excluir" onClick={onDelete} danger><Trash2 size={18} /></Action>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="px-3 py-4 text-center">
      <p className="text-[11px] font-bold text-muted-fg">{label}</p>
      <p className="mt-0.5 truncate font-display text-lg font-bold tabular-nums">{value}</p>
      <p className="truncate text-[11px] text-muted-fg">{sub}</p>
    </div>
  );
}

function Action({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <motion.button
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      className={`flex flex-col items-center gap-1 rounded-2xl py-3 text-xs font-bold transition ${danger ? 'bg-bad-soft text-bad hover:brightness-95' : 'bg-accent text-fg hover:bg-muted'}`}
    >
      {children}
      {label}
    </motion.button>
  );
}
