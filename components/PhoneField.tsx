'use client';

import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { AlertTriangle, Check, ExternalLink, Wand2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { checkPhone, isUsable, type PhoneCheck } from '@/lib/phone';

const LOOK: Record<PhoneCheck['status'], { ring: string; chip: string; text: string; label: string }> = {
  empty: { ring: 'border-line-input', chip: '', text: 'text-muted-fg', label: '' },
  ok: { ring: 'border-ok', chip: 'bg-ok text-onstatus', text: 'text-ok', label: 'Certo' },
  fixed: { ring: 'border-ok', chip: 'bg-ok text-onstatus', text: 'text-ok', label: 'Ajustado' },
  warn: { ring: 'border-warn', chip: 'bg-warn-soft text-warn', text: 'text-warn', label: 'Confira' },
  short: { ring: 'border-bad', chip: 'bg-bad-soft text-bad', text: 'text-bad', label: 'Incompleto' },
  long: { ring: 'border-bad', chip: 'bg-bad-soft text-bad', text: 'text-bad', label: 'Longo' },
  invalid: { ring: 'border-bad', chip: 'bg-bad-soft text-bad', text: 'text-bad', label: 'Errado' },
};

/**
 * Campo de WhatsApp que confere o número enquanto você digita:
 * mostra se está certo, o que foi ajustado (ex.: o 0 do começo) e como o WhatsApp vai ver.
 * `onValid` recebe o número pronto (só dígitos) quando ele pode ser salvo, ou null se o campo ficou vazio.
 */
export function PhoneField({ id, label, initial, onValid, onRaw, showTest = true }: {
  id: string;
  label: React.ReactNode;
  initial: string;
  onValid: (value: string | null) => void;
  /** Recebe o texto a cada tecla (para o formulário conferir ao salvar). */
  onRaw?: (raw: string) => void;
  showTest?: boolean;
}) {
  const [raw, setRaw] = useState(initial);
  const [touched, setTouched] = useState(false);
  const [fixNote, setFixNote] = useState('');
  const c = useMemo(() => checkPhone(raw), [raw]);
  const look = LOOK[c.status];
  const shake = useAnimationControls();
  const usable = isUsable(c);
  // enquanto digita, só mostra erro quando já tem número suficiente ou depois de sair do campo
  const showBad = !usable && c.status !== 'empty' && (touched || raw.replace(/\D/g, '').length >= 10);

  useEffect(() => {
    setRaw(initial);
  }, [initial]);

  const commit = () => {
    setTouched(true);
    if (c.status === 'empty') return onValid(null);
    if (usable) {
      if (c.status === 'fixed') setFixNote(c.note);
      setRaw(c.display);
      onRaw?.(c.display);
      onValid(c.value);
    } else {
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.4 } });
    }
  };

  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <motion.div animate={shake} className="relative">
        <input
          id={id}
          inputMode="tel"
          autoComplete="tel"
          className={`input pr-28 ${c.status === 'empty' || (!usable && !showBad) ? '' : look.ring}`}
          placeholder="07700 900123"
          value={raw}
          onChange={(e) => { setRaw(e.target.value); setTouched(false); setFixNote(''); onRaw?.(e.target.value); }}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
          aria-invalid={showBad}
          aria-describedby={`${id}-hint`}
        />
        <AnimatePresence>
          {(usable || showBad) && (
            <span key={look.label} className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center">
            <motion.span
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }}
              className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${look.chip}`}
            >
              {c.status === 'ok' && <Check size={13} strokeWidth={3} />}
              {c.status === 'fixed' && <Wand2 size={13} />}
              {c.status === 'warn' && <AlertTriangle size={13} />}
              {showBad && <X size={13} strokeWidth={3} />}
              {fixNote && c.status === 'ok' ? 'Ajustado' : look.label}
            </motion.span>
            </span>
          )}
        </AnimatePresence>
      </motion.div>

      <div id={`${id}-hint`} aria-live="polite" className="min-h-[2.5rem]">
        <AnimatePresence mode="wait" initial={false}>
          {c.status !== 'empty' && (usable || showBad) ? (
            <motion.div key={c.status + c.value} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              {usable && (
                <span className="rounded-lg bg-accent px-2 py-0.5 font-display font-bold tabular-nums">
                  {c.display}
                  {c.country && <span className="ml-1.5 font-sans text-xs font-normal text-muted-fg">{c.country}</span>}
                </span>
              )}
              <span className={look.text}>{fixNote && c.status === 'ok' ? fixNote : c.note}</span>
              {usable && showTest && (
                <a href={`https://wa.me/${c.value}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-primary underline-offset-2 hover:underline">
                  Testar no WhatsApp <ExternalLink size={12} />
                </a>
              )}
            </motion.div>
          ) : (
            <motion.p key="tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-xs text-muted-fg">
              Pode digitar do jeito que preferir, com ou sem 0 e +44. Eu arrumo para o formato do WhatsApp.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
