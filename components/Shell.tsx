'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, MotionConfig, motion, type PanInfo } from 'framer-motion';
import { CalendarDays, History, Home, Pin, PinOff, Settings, Sparkles, Users, Undo2, Wallet, TrendingUp, FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { repeatLate } from '@/lib/forecast';
import { useData } from '@/lib/data';
import { bucketOf } from '@/lib/schedule';
import { notifyDueSlots } from '@/lib/notify';
import { HASH_ROUTER, useHash } from '@/lib/route';

// Na prévia (rotas por "#"), usa <a> comum para o navegador disparar o hashchange.
const NavLink = (props: React.ComponentProps<'a'> & { href: string }) =>
  HASH_ROUTER ? <a {...props} /> : <Link {...props} />;

const NAV = [
  { href: '/', label: 'Resumo', icon: Home },
  { href: '/pagamentos', label: 'Pagamentos', icon: Wallet },
  { href: '/clientes', label: 'Clientes', icon: Users },
  { href: '/calendario', label: 'Calendário', icon: CalendarDays },
  { href: '/historico', label: 'Histórico', icon: History },
  { href: '/evolucao', label: 'Evolução', icon: TrendingUp },
  { href: '/relatorios', label: 'Relatórios', icon: FileText },
  { href: '/config', label: 'Ajustes', icon: Settings },
];

const RAIL = 84; // largura fechada (só ícones)
const RAIL_OPEN = 260; // largura aberta
const spring = { type: 'spring', stiffness: 380, damping: 32 } as const;
const PIN_KEY = 'luxeclean:menu-fixo';

export function Shell({ children }: { children: React.ReactNode }) {
  const realPath = usePathname();
  const hash = useHash();
  const path = HASH_ROUTER ? (hash && hash !== 'hoje' ? `/${hash}` : '/') : realPath;
  const hrefOf = (href: string) => (HASH_ROUTER ? (href === '/' ? '#hoje' : `#${href.slice(1)}`) : href);
  const { toasts, dismissToast, payments, clientById, today, ready, mode } = useData();

  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const railOpen = hover || pinned;

  useEffect(() => {
    try {
      setPinned(localStorage.getItem(PIN_KEY) === '1');
    } catch {
      /* sem armazenamento */
    }
  }, []);
  const togglePin = () => {
    setPinned((v) => {
      try {
        localStorage.setItem(PIN_KEY, v ? '0' : '1');
      } catch {
        /* sem armazenamento */
      }
      return !v;
    });
  };

  // fecha a gaveta do celular ao trocar de tela ou com Esc
  useEffect(() => {
    setDrawer(false);
  }, [path]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  // registra o service worker (app instalável)
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production' && !HASH_ROUTER) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }, []);

  // quantos recebimentos pedem atenção hoje (atrasados + de hoje)
  const dueCount = useMemo(
    () =>
      ready
        ? payments.filter((p) => clientById.get(p.client_id)?.status === 'active' && ['today', 'late'].includes(bucketOf(p, today))).length
        : 0,
    [ready, payments, clientById, today],
  );

  // quem deve mais de uma vez entra no aviso
  const repeatText = useMemo(() => {
    const lates = payments.flatMap((p) => {
      const c = clientById.get(p.client_id);
      return c?.status === 'active' && bucketOf(p, today) === 'late' ? [{ client_id: c.id, name: c.name, amount: p.amount }] : [];
    });
    const r = repeatLate(lates);
    if (!r.length) return '';
    return ` Atrasado mais de uma vez: ${r.slice(0, 3).map((x) => `${x.name} (${x.n})`).join(', ')}${r.length > 3 ? ` e mais ${r.length - 3}` : ''}.`;
  }, [payments, clientById, today]);

  // lembretes do dia: manhã e tarde (horário de Londres), confere a cada minuto
  const { settings } = useData();
  useEffect(() => {
    if (!ready || !dueCount) return;
    const run = () => {
      const slots = [settings.reminder_time, settings.reminder_time_pm].filter(Boolean).sort();
      notifyDueSlots(
        today,
        slots,
        'LuxeClean',
        (dueCount === 1 ? 'Você tem 1 recebimento para confirmar hoje.' : `Você tem ${dueCount} recebimentos para confirmar hoje.`) + repeatText,
      );
    };
    run();
    const t = setInterval(run, 60_000);
    return () => clearInterval(t);
  }, [ready, dueCount, repeatText, today, settings.reminder_time, settings.reminder_time_pm]);

  const isActive = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh">
        {/* ---------- computador: trilho lateral que abre ao passar o mouse ---------- */}
        <AnimatePresence>
          {hover && !pinned && (
            <motion.div
              className="fixed inset-0 z-30 hidden bg-fg/10 backdrop-blur-[1px] lg:block"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            />
          )}
        </AnimatePresence>
        <motion.aside
          className="fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden bg-side py-5 text-side-fg shadow-[8px_0_32px_-16px_rgba(0,0,0,0.35)] lg:flex"
          initial={false}
          animate={{ width: railOpen ? RAIL_OPEN : RAIL }}
          transition={spring}
          onHoverStart={() => setHover(true)}
          onHoverEnd={() => setHover(false)}
          onFocus={() => setHover(true)}
          onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setHover(false)}
          aria-label="Menu"
        >
          <div className="flex items-center gap-3 px-[22px]">
            <motion.span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-card text-primary"
              animate={{ rotate: railOpen ? 180 : 0, scale: railOpen ? 1.05 : 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 14 }}
            >
              <Sparkles size={20} />
            </motion.span>
            <Label show={railOpen} i={0} className="font-display text-lg font-bold">LuxeClean</Label>
          </div>

          <nav className="mt-8 flex flex-col gap-1.5 px-3">
            {NAV.map(({ href, label, icon: Icon }, i) => {
              const active = isActive(href);
              return (
                <NavLink
                  key={href}
                  href={hrefOf(href)}
                  title={railOpen ? undefined : label}
                  aria-current={active ? 'page' : undefined}
                  className="group relative flex h-12 items-center gap-3 rounded-2xl px-[18px] font-bold outline-none"
                >
                  {active && (
                    <motion.span layoutId="rail-active" className="absolute inset-0 rounded-2xl bg-card shadow-soft" transition={spring} />
                  )}
                  {!active && <span className="absolute inset-0 rounded-2xl bg-white/0 transition group-hover:bg-white/10 group-focus-visible:bg-white/10" />}
                  <motion.span
                    className={`relative z-10 ${active ? 'text-primary' : 'text-side-fg/85'}`}
                    whileHover={{ scale: 1.18, rotate: -8 }}
                    whileTap={{ scale: 0.9 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 12 }}
                  >
                    <Icon size={22} />
                    {href === '/pagamentos' && dueCount > 0 && <Badge n={dueCount} small={!railOpen} />}
                  </motion.span>
                  <Label show={railOpen} i={i + 1} className={`relative z-10 ${active ? 'text-primary' : 'text-side-fg/90'}`}>
                    {label}
                  </Label>
                </NavLink>
              );
            })}
          </nav>

          <div className="mt-auto flex flex-col gap-2 px-3">
            <button
              onClick={togglePin}
              className="flex h-11 items-center gap-3 rounded-2xl px-[19px] text-sm font-bold text-side-fg/70 transition hover:bg-white/10 hover:text-side-fg"
              aria-pressed={pinned}
              title={pinned ? 'Soltar o menu' : 'Deixar o menu aberto'}
            >
              <motion.span animate={{ rotate: pinned ? 0 : 45 }} transition={spring} className="shrink-0">
                {pinned ? <PinOff size={20} /> : <Pin size={20} />}
              </motion.span>
              <Label show={railOpen} i={7}>{pinned ? 'Soltar menu' : 'Fixar aberto'}</Label>
            </button>
          </div>
        </motion.aside>

        {/* ---------- celular: cabeçalho com botão de menu + puxador na borda ---------- */}
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-bg/85 px-4 py-3 backdrop-blur lg:hidden">
          <MenuButton open={drawer} onClick={() => setDrawer((v) => !v)} badge={dueCount} />
          <span className="font-display text-lg font-bold text-primary">LuxeClean</span>
        </header>

        {/* puxador minimalista na borda: toque ou arraste para a direita */}
        <motion.button
          className="group fixed left-0 top-1/2 z-30 flex h-28 w-5 -translate-y-1/2 items-center lg:hidden"
          aria-label="Abrir menu"
          onClick={() => setDrawer(true)}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.5}
          onDragEnd={(_e, info: PanInfo) => info.offset.x > 24 && setDrawer(true)}
          animate={{ opacity: drawer ? 0 : 1 }}
        >
          <span className="ml-1 h-10 w-[3px] rounded-full bg-primary/30 transition-all duration-300 group-hover:h-14 group-hover:bg-primary group-active:h-14 group-active:bg-primary" />
        </motion.button>

        <AnimatePresence>
          {drawer && (
            <>
              <motion.div
                className="fixed inset-0 z-40 bg-fg/40 backdrop-blur-sm lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setDrawer(false)}
              />
              <motion.aside
                className="safe-bottom fixed inset-y-0 left-0 z-50 flex w-[82vw] max-w-[300px] flex-col rounded-r-[2rem] bg-side px-4 pt-5 text-side-fg shadow-2xl lg:hidden"
                initial={{ x: '-105%' }}
                animate={{ x: 0 }}
                exit={{ x: '-105%' }}
                transition={spring}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={{ left: 0.7, right: 0.05 }}
                onDragEnd={(_e, info: PanInfo) => (info.offset.x < -70 || info.velocity.x < -400) && setDrawer(false)}
                role="dialog"
                aria-modal="true"
                aria-label="Menu"
              >
                <div className="flex items-center gap-3 px-2">
                  <motion.span
                    className="flex h-11 w-11 items-center justify-center rounded-xl bg-card text-primary"
                    initial={{ rotate: -180, scale: 0.4 }}
                    animate={{ rotate: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 12, delay: 0.05 }}
                  >
                    <Sparkles size={22} />
                  </motion.span>
                  <span className="font-display text-xl font-bold">LuxeClean</span>
                </div>

                {dueCount > 0 && (
                  <motion.div
                    className="mt-5 rounded-2xl bg-hl px-4 py-3 text-hl-fg"
                    initial={{ opacity: 0, y: 12, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ ...spring, delay: 0.1 }}
                  >
                    <p className="text-xs font-bold opacity-90">Para confirmar hoje</p>
                    <p className="font-display text-2xl font-bold">{dueCount}</p>
                  </motion.div>
                )}

                <motion.nav
                  className="mt-5 flex flex-col gap-1.5"
                  initial="hidden"
                  animate="show"
                  variants={{ show: { transition: { staggerChildren: 0.05, delayChildren: 0.12 } } }}
                >
                  {NAV.map(({ href, label, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <motion.div key={href} variants={{ hidden: { opacity: 0, x: -24 }, show: { opacity: 1, x: 0, transition: spring } }}>
                        <NavLink
                          href={hrefOf(href)}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setDrawer(false)}
                          className="relative flex h-14 items-center gap-4 rounded-2xl px-4 text-base font-bold active:scale-[0.97]"
                        >
                          {active && <motion.span layoutId="drawer-active" className="absolute inset-0 rounded-2xl bg-card" transition={spring} />}
                          <span className={`relative z-10 ${active ? 'text-primary' : 'text-side-fg/85'}`}>
                            <Icon size={24} />
                            {href === '/pagamentos' && dueCount > 0 && <Badge n={dueCount} small />}
                          </span>
                          <span className={`relative z-10 ${active ? 'text-primary' : ''}`}>{label}</span>
                        </NavLink>
                      </motion.div>
                    );
                  })}
                </motion.nav>

                <p className="mb-4 mt-auto px-2 text-xs text-side-fg/60">Arraste para a esquerda para fechar</p>
              </motion.aside>
            </>
          )}
        </AnimatePresence>

        {/* ---------- conteúdo ---------- */}
        <motion.div
          className="min-w-0 lg:pl-[var(--rail)]"
          style={{ ['--rail' as string]: `${pinned ? RAIL_OPEN : RAIL}px`, transition: 'padding 0.35s cubic-bezier(.2,.8,.2,1)' }}
        >
          <main className="mx-auto max-w-6xl px-4 pb-24 pt-2 lg:px-10 lg:pb-12 lg:pt-8">{children}</main>
        </motion.div>

        {/* avisos */}
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[60] flex flex-col items-center gap-2 px-4">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                layout
                initial={{ y: 20, opacity: 0, scale: 0.95 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: 10, opacity: 0 }}
                className={`pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-onstatus shadow-lg ${
                  t.tone === 'success' ? 'bg-ok' : t.tone === 'danger' ? 'bg-bad' : 'bg-fg'
                }`}
              >
                {t.text}
                {t.undo && (
                  <button
                    className="flex items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1 hover:bg-white/30"
                    onClick={() => {
                      t.undo?.();
                      dismissToast(t.id);
                    }}
                  >
                    <Undo2 size={14} /> Desfazer
                  </button>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}

/** Texto do menu que entra deslizando quando o trilho abre. */
function Label({ show, i, className = '', children }: { show: boolean; i: number; className?: string; children: React.ReactNode }) {
  return (
    <motion.span
      className={`whitespace-nowrap ${className}`}
      initial={false}
      animate={show ? { opacity: 1, x: 0, transition: { delay: 0.04 * i, ...spring } } : { opacity: 0, x: -12, transition: { duration: 0.12 } }}
      aria-hidden={!show}
    >
      {children}
    </motion.span>
  );
}

function Badge({ n, small }: { n: number; small?: boolean }) {
  return (
    <motion.span
      key={n}
      className={`absolute -right-2.5 -top-2 flex items-center justify-center rounded-full bg-hl font-bold text-hl-fg ring-2 ring-side ${small ? 'h-[18px] min-w-[18px] px-1 text-[10px]' : 'h-5 min-w-5 px-1 text-[11px]'}`}
      initial={{ scale: 0 }}
      animate={{ scale: [0, 1.3, 1] }}
      transition={{ duration: 0.4 }}
      aria-label={`${n} para confirmar`}
    >
      {n}
    </motion.span>
  );
}

/** Botão de menu que vira um X. */
function MenuButton({ open, onClick, badge }: { open: boolean; onClick: () => void; badge: number }) {
  return (
    <button onClick={onClick} className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-fg shadow-glow active:scale-90" aria-label={open ? 'Fechar menu' : 'Abrir menu'} aria-expanded={open}>
      <span className="relative block h-4 w-5">
        <motion.span className="absolute left-0 top-0 h-0.5 w-5 rounded-full bg-current" animate={open ? { y: 7, rotate: 45 } : { y: 0, rotate: 0 }} transition={spring} />
        <motion.span className="absolute left-0 top-[7px] h-0.5 w-5 rounded-full bg-current" animate={{ opacity: open ? 0 : 1, scaleX: open ? 0 : 1 }} transition={spring} />
        <motion.span className="absolute left-0 top-[14px] h-0.5 w-5 rounded-full bg-current" animate={open ? { y: -7, rotate: -45 } : { y: 0, rotate: 0 }} transition={spring} />
      </span>
      {badge > 0 && !open && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-hl px-1 text-[11px] font-bold text-hl-fg ring-2 ring-bg">{badge}</span>
      )}
    </button>
  );
}
