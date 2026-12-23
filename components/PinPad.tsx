'use client';

import { useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { Delete } from 'lucide-react';

export const PIN_MIN = 4;
export const PIN_MAX = 8;

/**
 * Teclado numérico com bolinhas.
 * - `length` conhecido (login): mostra esse número de bolinhas e chama onComplete ao completar.
 * - sem `length` (criar PIN): bolinhas crescem até PIN_MAX; quem usa decide quando continuar.
 */
export function PinPad({
  value,
  onChange,
  length,
  onComplete,
  error,
  disabled,
  tone = 'light',
  extra,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  onComplete?: (v: string) => void;
  error?: string;
  disabled?: boolean;
  tone?: 'light' | 'dark';
  extra?: React.ReactNode;
}) {
  const shake = useAnimationControls();
  const max = length || PIN_MAX;
  const ref = useRef({ value, onChange, onComplete, max, disabled, length });
  ref.current = { value, onChange, onComplete, max, disabled, length };

  useEffect(() => {
    if (error) shake.start({ x: [0, -12, 12, -8, 8, -3, 0], transition: { duration: 0.42 } });
  }, [error, shake]);

  function press(d: string) {
    const c = ref.current;
    if (c.disabled || c.value.length >= c.max) return;
    const next = c.value + d;
    c.onChange(next);
    if (c.length && next.length === c.length) setTimeout(() => ref.current.onComplete?.(next), 120);
  }
  function back() {
    const c = ref.current;
    if (!c.disabled) c.onChange(c.value.slice(0, -1));
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter' && !ref.current.length) ref.current.onComplete?.(ref.current.value);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dots = length || Math.max(PIN_MIN, value.length + (value.length < PIN_MAX ? 1 : 0));
  const dark = tone === 'dark';

  return (
    <div className="select-none">
      <motion.div animate={shake} className="mb-2 flex h-6 items-center justify-center gap-3.5" aria-label={`${value.length} números digitados`}>
        {Array.from({ length: dots }).map((_, i) => {
          const filled = i < value.length;
          return (
            <motion.span
              key={i}
              initial={false}
              animate={{ scale: filled ? 1 : 0.7, opacity: filled ? 1 : length ? 0.45 : i === value.length ? 0.45 : 0.2 }}
              transition={{ type: 'spring', stiffness: 520, damping: 22 }}
              className={`h-3.5 w-3.5 rounded-full ${error ? (dark ? 'bg-hl' : 'bg-bad') : dark ? 'bg-primary-fg' : 'bg-primary'} ${filled ? '' : 'ring-2 ring-inset ' + (dark ? 'ring-primary-fg/60 !bg-transparent' : 'ring-primary/50 !bg-transparent')}`}
            />
          );
        })}
      </motion.div>
      <p className={`mb-4 h-5 text-center text-sm font-semibold ${error ? (dark ? 'text-primary-fg' : 'text-bad') : 'opacity-0'}`} role="alert">{error || '.'}</p>

      <div className="mx-auto grid max-w-[264px] grid-cols-3 gap-3.5 [@media(max-height:740px)]:max-w-[216px] [@media(max-height:740px)]:gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Key key={d} dark={dark} onClick={() => press(d)} disabled={disabled} label={d}>{d}</Key>
        ))}
        <div className="flex items-center justify-center">{extra}</div>
        <Key dark={dark} onClick={() => press('0')} disabled={disabled} label="0">0</Key>
        <Key dark={dark} onClick={back} disabled={disabled || !value} label="Apagar" ghost>
          <Delete size={24} />
        </Key>
      </div>
    </div>
  );
}

function Key({ children, onClick, disabled, label, dark, ghost }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string; dark?: boolean; ghost?: boolean }) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      whileTap={{ scale: 0.88 }}
      className={`flex aspect-square items-center justify-center rounded-full font-display text-[26px] font-semibold transition-colors disabled:opacity-40 ${
        ghost
          ? dark ? 'text-primary-fg hover:bg-white/10' : 'text-primary hover:bg-accent'
          : dark
            ? 'bg-white/10 text-primary-fg hover:bg-white/20 active:bg-white/25'
            : 'bg-accent text-fg hover:bg-muted active:bg-muted'
      }`}
    >
      {children}
    </motion.button>
  );
}
