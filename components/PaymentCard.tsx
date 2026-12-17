'use client';

import { motion } from 'framer-motion';
import { Check, Clock, MessageCircle, X } from 'lucide-react';
import { useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import type { Client, Payment } from '@/lib/types';
import { addDays, type Bucket, dateBR, effectiveDate, freqLabel, money, relativeLabel } from '@/lib/schedule';
import { chargeLink } from '@/lib/whatsapp/link';
import { useData } from '@/lib/data';
import { Avatar, Sheet } from './ui';

const TONE: Record<Exclude<Bucket, 'later'>, { card: string; date: string }> = {
  late: { card: 'bg-bad-soft ring-bad/30', date: 'text-bad' },
  today: { card: 'bg-warn-soft ring-warn/35', date: 'text-warn' },
  soon: { card: 'bg-card ring-line', date: 'text-primary' },
  received: { card: 'bg-card ring-ok/25', date: 'text-ok' },
};

export function PaymentCard({ payment, client, bucket }: { payment: Payment; client: Client; bucket: Exclude<Bucket, 'later'> }) {
  const { confirmReceived, markNotReceived, postpone, today } = useData();
  const [postponeOpen, setPostponeOpen] = useState(false);
  const okRef = useRef<HTMLButtonElement>(null);
  const eff = effectiveDate(payment);
  const link = chargeLink(client, payment);
  const tone = TONE[bucket];

  function received() {
    const r = okRef.current?.getBoundingClientRect();
    if (r && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      confetti({
        particleCount: 45,
        spread: 60,
        startVelocity: 28,
        scalar: 0.8,
        ticks: 120,
        colors: ['#FF5134', '#11514D', '#1A8656', '#7CB57D', '#5187AB', '#FFF2B5'],
        origin: { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight },
      });
    }
    confirmReceived(payment.id);
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, x: 40, transition: { duration: 0.25 } }}
      className={`rounded-3xl p-4 shadow-soft ring-1 ${tone.card}`}
    >
      <div className="flex items-center gap-3">
        <Avatar name={client.name} color={client.color} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{client.name}</p>
          <p className={`text-sm font-semibold ${tone.date}`}>
            {bucket === 'received' && payment.received_at
              ? `Recebido ${dateBR(payment.due_date)}`
              : `${dateBR(eff)} · ${relativeLabel(eff, today)}`}
            {payment.status === 'postponed' && bucket !== 'received' && ' · adiado'}
          </p>
          {bucket !== 'received' && <p className="text-xs text-muted-fg">{freqLabel(client)}</p>}
        </div>
        <p className="text-right text-lg font-extrabold tabular-nums">{money(payment.amount, payment.currency)}</p>
      </div>

      {bucket !== 'received' && (
        <div className="mt-3 flex gap-2">
          <button ref={okRef} onClick={received} className="btn flex-1 whitespace-nowrap bg-ok px-2 text-onstatus hover:bg-ok/90">
            <Check size={18} strokeWidth={3} /> Recebi
          </button>
          {(bucket === 'today' || (bucket === 'late' && payment.status !== 'overdue')) && (
            <button onClick={() => markNotReceived(payment.id)} aria-label="Não recebi" className="btn flex-1 whitespace-nowrap bg-card px-2 text-bad ring-1 ring-bad/30 hover:bg-bad-soft">
              <X size={18} strokeWidth={3} /> Não
            </button>
          )}
          <button onClick={() => setPostponeOpen(true)} className="btn bg-card px-3 text-warn ring-1 ring-warn/35 hover:bg-warn-soft" aria-label="Adiar">
            <Clock size={18} strokeWidth={2.5} /> <span className="hidden sm:inline">Adiar</span>
          </button>
          {link && (
            <a href={link} target="_blank" rel="noreferrer" className="btn bg-[#25D366] px-3 text-onstatus hover:brightness-95" aria-label={`Cobrar ${client.name} no WhatsApp`}>
              <MessageCircle size={18} strokeWidth={2.5} />
            </a>
          )}
        </div>
      )}

      <PostponeSheet
        open={postponeOpen}
        onClose={() => setPostponeOpen(false)}
        base={eff > today ? eff : today}
        today={today}
        onPick={(d) => {
          postpone(payment.id, d);
          setPostponeOpen(false);
        }}
      />
    </motion.div>
  );
}

export function PostponeSheet({ open, onClose, base, today, onPick }: { open: boolean; onClose: () => void; base: string; today: string; onPick: (d: string) => void }) {
  const [date, setDate] = useState('');
  const [error, setError] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Adiar para quando?">
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-ghost flex-col gap-0 py-4 text-base" onClick={() => onPick(addDays(base, 1))}>+1 dia<span className="text-xs font-normal opacity-70">{dateBR(addDays(base, 1))}</span></button>
        <button className="btn-ghost flex-col gap-0 py-4 text-base" onClick={() => onPick(addDays(base, 3))}>+3 dias<span className="text-xs font-normal opacity-70">{dateBR(addDays(base, 3))}</span></button>
      </div>
      <label className="label mt-5" htmlFor="pdate">Ou escolha a data</label>
      <div className="flex gap-2">
        <input id="pdate" type="date" min={today} className="input" value={date} onChange={(e) => { setDate(e.target.value); setError(''); }} />
        <button
          className="btn-primary"
          onClick={() => {
            if (!date) return setError('Escolha uma data primeiro.');
            if (date < today) return setError('A data precisa ser hoje ou depois.');
            onPick(date);
          }}
        >
          Adiar
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-bad">{error}</p>}
    </Sheet>
  );
}
