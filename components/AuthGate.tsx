'use client';

import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Lock, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { PinPad } from '@/components/PinPad';
import { PinSetup } from '@/components/PinSetup';
import { hasServer, hasSupabase, supabase } from '@/lib/store';

/** Com Supabase configurado, exige login por e-mail (link mágico). No modo demonstração, libera direto. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  if (hasServer) return <ServerGate>{children}</ServerGate>;
  return <SupabaseGate>{children}</SupabaseGate>;
}

/** No servidor próprio: PIN numérico (a senha do .env fica só para recuperar). */
function ServerGate({ children }: { children: React.ReactNode }) {
  const [stage, setStage] = useState<'loading' | 'login' | 'create' | 'ok'>('loading');
  const [info, setInfo] = useState<PinInfo>({ pinSet: true, pinLength: 0, lockedFor: 0 });

  async function refresh() {
    const [me, pi] = await Promise.all([
      fetch('/api/me', { cache: 'no-store' }).then((r) => r.ok).catch(() => false),
      fetch('/api/login', { cache: 'no-store' }).then((r) => r.json() as Promise<PinInfo>).catch(() => null),
    ]);
    if (pi) setInfo(pi);
    if (!me) return setStage('login');
    setStage(pi && !pi.pinSet ? 'create' : 'ok');
  }
  useEffect(() => {
    refresh();
  }, []);

  if (stage === 'loading') return <div className="flex min-h-dvh items-center justify-center bg-primary text-primary-fg/70">Carregando…</div>;
  if (stage === 'login') return <PinLogin info={info} onDone={(pinSet) => setStage(pinSet ? 'ok' : 'create')} />;
  if (stage === 'create')
    return (
      <Screen>
        <PinSetup tone="dark" intro="Crie um PIN de números para entrar rápido daqui pra frente." onDone={() => setStage('ok')} onCancel={() => setStage('ok')} cancelLabel="Agora não" />
      </Screen>
    );
  return <>{children}</>;
}

type PinInfo = { pinSet: boolean; pinLength: number; lockedFor: number };

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-primary px-6 py-10 text-primary-fg [@media(max-height:740px)]:py-4">
      <motion.div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-hl/20 blur-3xl" animate={{ scale: [1, 1.12, 1], opacity: [0.6, 0.9, 0.6] }} transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="relative w-full max-w-xs">
        <div className="mb-8 flex flex-col items-center gap-3 [@media(max-height:740px)]:mb-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 shadow-glow"><Sparkles size={28} /></span>
          <span className="font-display text-2xl font-bold">LuxeClean</span>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

function useCountdown(initial: number) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return [left, setLeft] as const;
}

function fmt(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}:${String(s).padStart(2, '0')}`;
}

async function postLogin(payload: { pin?: string; password?: string }) {
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  return { ok: !!r?.ok, error: (j.error as string) || 'Sem conexão. Tente de novo.', lockedFor: (j.lockedFor as number) || 0, pinSet: !!j.pinSet };
}

function PinLogin({ info, onDone }: { info: PinInfo; onDone: (pinSet: boolean) => void }) {
  const [mode, setMode] = useState<'pin' | 'password'>(info.pinSet ? 'pin' : 'password');
  const [pin, setPin] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useCountdown(info.lockedFor);

  async function send(payload: { pin?: string; password?: string }) {
    setBusy(true);
    const r = await postLogin(payload);
    setBusy(false);
    if (r.ok) return onDone(r.pinSet);
    setError(r.error);
    if (r.lockedFor) setLocked(r.lockedFor);
    setPin('');
  }

  return (
    <Screen>
      {locked > 0 && (
        <div className="mb-6 rounded-2xl bg-white/10 p-4 text-center text-sm">
          <Lock size={18} className="mx-auto mb-1" />
          Acesso travado por segurança.<br />Tente de novo em <b className="font-display tabular-nums">{fmt(locked)}</b>
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        {mode === 'pin' ? (
          <motion.div key="pin" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
            <p className="mb-5 text-center text-sm text-primary-fg/80">Digite seu PIN</p>
            <PinPad
              tone="dark"
              value={pin}
              onChange={(v) => { setPin(v); if (v) setError(''); }}
              length={info.pinLength}
              onComplete={(v) => send({ pin: v })}
              error={error}
              disabled={busy || locked > 0}
              extra={
                <button type="button" onClick={() => { setMode('password'); setError(''); }} className="text-xs font-semibold text-primary-fg/70 underline-offset-4 hover:underline">
                  Esqueci
                </button>
              }
            />
          </motion.div>
        ) : (
          <motion.form
            key="pw"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            onSubmit={(e) => { e.preventDefault(); if (!pw) return setError('Digite a senha.'); send({ password: pw }); }}
            className="card p-6 text-fg"
          >
            <p className="mb-4 text-sm text-muted-fg">
              {info.pinSet ? 'Entre com a senha de recuperação do servidor. Depois, troque o PIN em Ajustes.' : 'Primeiro acesso: entre com a senha do servidor. Em seguida você cria seu PIN.'}
            </p>
            <label className="label" htmlFor="pw">Senha</label>
            <input id="pw" type="password" autoComplete="current-password" className="input" value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} disabled={locked > 0} />
            {error && <p className="mt-2 text-sm text-bad">{error}</p>}
            <button className="btn-primary mt-4 w-full" disabled={busy || locked > 0}>{busy ? 'Entrando…' : 'Entrar'}</button>
            {info.pinSet && (
              <button type="button" onClick={() => { setMode('pin'); setError(''); }} className="mt-3 w-full text-sm font-semibold text-primary">
                Voltar para o PIN
              </button>
            )}
          </motion.form>
        )}
      </AnimatePresence>
    </Screen>
  );
}

function SupabaseGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(hasSupabase ? undefined : null);

  useEffect(() => {
    if (!hasSupabase) return;
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!hasSupabase) return <>{children}</>;
  if (session === undefined) return <div className="flex min-h-dvh items-center justify-center text-muted-fg">Carregando…</div>;
  if (!session) return <Login />;
  return <>{children}</>;
}

function Login() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Digite um e-mail válido.');
    setBusy(true);
    const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
    setBusy(false);
    if (error) setError('Não deu para enviar o link. Tente de novo.');
    else setSent(true);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-primary p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-onstatus"><Sparkles size={22} /></span>
          <span className="text-xl font-extrabold">LuxeClean</span>
        </div>
        {sent ? (
          <p className="text-muted-fg">Enviamos um link de acesso para <b>{email}</b>. Abra seu e-mail e toque no link.</p>
        ) : (
          <>
            <label className="label" htmlFor="email">Seu e-mail</label>
            <input id="email" type="email" className="input" placeholder="voce@empresa.com" value={email} onChange={(e) => { setEmail(e.target.value); setError(''); }} />
            {error && <p className="mt-2 text-sm text-bad">{error}</p>}
            <button className="btn-primary mt-4 w-full" disabled={busy}>{busy ? 'Enviando…' : 'Receber link de acesso'}</button>
          </>
        )}
      </form>
    </div>
  );
}
