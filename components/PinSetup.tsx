'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { PIN_MIN, PinPad } from '@/components/PinPad';

type Step = 'current' | 'new' | 'confirm' | 'done';

/** Cria ou troca o PIN: (atual) → novo → confirmar. */
export function PinSetup({
  tone = 'light',
  intro,
  needCurrent,
  onDone,
  onCancel,
  cancelLabel = 'Cancelar',
}: {
  tone?: 'light' | 'dark';
  intro?: string;
  needCurrent?: boolean;
  onDone: () => void;
  onCancel?: () => void;
  cancelLabel?: string;
}) {
  const [step, setStep] = useState<Step>(needCurrent ? 'current' : 'new');
  const [currentLen, setCurrentLen] = useState(0);
  const [current, setCurrent] = useState('');
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dark = tone === 'dark';

  useEffect(() => {
    if (!needCurrent) return;
    fetch('/api/login', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { setCurrentLen(j.pinLength || 0); if (!j.pinSet) setStep('new'); })
      .catch(() => undefined);
  }, [needCurrent]);

  function go(next: Step) {
    setValue('');
    setError('');
    setStep(next);
  }

  async function save(pin: string) {
    setBusy(true);
    const r = await fetch('/api/pin', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, pin }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) {
      go('done');
      setTimeout(onDone, 1100);
      return;
    }
    if (r?.status === 403) {
      setCurrent('');
      go('current');
      setError(j.error || 'PIN atual errado.');
      return;
    }
    setFirst('');
    go('new');
    setError(j.error || 'Não deu para salvar. Tente de novo.');
  }

  function continueNew() {
    if (value.length < PIN_MIN) return setError(`Use pelo menos ${PIN_MIN} números.`);
    const weak = weakLocal(value);
    if (weak) {
      setValue('');
      return setError(weak);
    }
    setFirst(value);
    go('confirm');
  }

  const title = { current: 'Digite seu PIN atual', new: 'Escolha um PIN novo', confirm: 'Digite de novo para confirmar', done: 'PIN salvo' }[step];
  const sub = { current: '', new: `De ${PIN_MIN} a 8 números`, confirm: '', done: '' }[step];

  return (
    <div>
      {intro && step !== 'done' && <p className={`mb-4 text-center text-sm ${dark ? 'text-primary-fg/80' : 'text-muted-fg'}`}>{intro}</p>}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}>
          {step === 'done' ? (
            <div className="flex flex-col items-center gap-3 py-10">
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 16 }} className="flex h-16 w-16 items-center justify-center rounded-full bg-ok text-onstatus">
                <Check size={32} />
              </motion.span>
              <p className="font-display text-lg font-bold">{title}</p>
            </div>
          ) : (
            <>
              <p className="text-center font-display text-lg font-bold">{title}</p>
              <p className={`mb-4 h-4 text-center text-xs ${dark ? 'text-primary-fg/70' : 'text-muted-fg'}`}>{sub}</p>
              <PinPad
                tone={tone}
                value={value}
                onChange={(v) => { setValue(v); if (v) setError(''); }}
                length={step === 'current' ? currentLen || undefined : step === 'confirm' ? first.length : undefined}
                error={error}
                disabled={busy}
                onComplete={(v) => {
                  if (step === 'current') { setCurrent(v); go('new'); }
                  else if (step === 'confirm') {
                    if (v !== first) { setFirst(''); go('new'); setError('Os PINs não batem. Escolha de novo.'); }
                    else save(v);
                  } else continueNew();
                }}
              />
              <div className="mt-5 flex items-center justify-center gap-3">
                {onCancel && (
                  <button type="button" onClick={onCancel} className={`rounded-full px-4 py-2 text-sm font-semibold ${dark ? 'text-primary-fg/75 hover:bg-white/10' : 'text-muted-fg hover:bg-accent'}`}>
                    {cancelLabel}
                  </button>
                )}
                {(step === 'new' || (step === 'current' && !currentLen)) && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    disabled={step === 'new' ? value.length < PIN_MIN : !value}
                    onClick={() => (step === 'new' ? continueNew() : (setCurrent(value), go('new')))}
                    className={`rounded-full px-6 py-2.5 text-sm font-bold transition disabled:opacity-40 ${dark ? 'bg-hl text-hl-fg shadow-glow' : 'btn-primary'}`}
                  >
                    Continuar
                  </motion.button>
                )}
              </div>
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function weakLocal(pin: string): string | null {
  if (/^(\d)\1+$/.test(pin)) return 'Números todos iguais são fáceis de adivinhar.';
  const d = pin.split('').map(Number);
  if (d.every((v, i) => i === 0 || v === (d[i - 1] + 1) % 10) || d.every((v, i) => i === 0 || v === (d[i - 1] + 9) % 10)) return 'Sequências como 1234 são fáceis de adivinhar.';
  return null;
}
