'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect } from 'react';

/** Cores por pessoa da identidade LuxeClean: forte → suave. */
export const PERSON_COLORS: Record<string, string> = {
  '#007834': '#E2F9E6',
  '#0465AF': '#E1F4FF',
  '#714CA6': '#F5EDFF',
  '#9B3B6E': '#FFE9F5',
  '#905300': '#FFEFD8',
  '#007A7C': '#D8FAF9',
};

/** Iniciais do nome sobre a cor da pessoa (ex.: "Ana Souza" → "AS"; "Dona Lúcia" → "DL"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0][0] ?? '';
  const last = parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] ?? '';
  return (first + last).toUpperCase();
}

export function Avatar({ name, color, size = 44 }: { name: string; color: string; size?: number }) {
  const soft = PERSON_COLORS[color.toUpperCase()] ?? `${color}26`;
  return (
    <span
      className="avatar inline-flex shrink-0 items-center justify-center rounded-[30%] font-display font-bold tracking-tight"
      style={{ width: size, height: size, fontSize: Math.max(10, size * 0.36), ['--soft' as string]: soft, ['--strong' as string]: color }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

/** Painel que sobe de baixo no celular e vira janela centralizada no computador. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-fg/40 backdrop-blur-[2px] sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="safe-bottom max-h-[92dvh] w-full overflow-y-auto rounded-t-[2rem] bg-card p-5 sm:max-w-lg sm:rounded-[2rem] sm:p-6"
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">{title}</h2>
              <button onClick={onClose} className="rounded-full p-2 hover:bg-accent" aria-label="Fechar">
                <X size={20} />
              </button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmSheet({
  open,
  title,
  text,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-muted-fg">{text}</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button
          className="btn bg-bad text-onstatus hover:bg-bad/90"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

export function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="card flex flex-col items-center px-6 py-10 text-center">
      <div className="mb-3 text-primary">{icon}</div>
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm text-muted-fg">{text}</p>
    </div>
  );
}
