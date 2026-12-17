'use client';

import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Sparkles } from 'lucide-react';
import { hasServer, hasSupabase, supabase } from '@/lib/store';

/** Com Supabase configurado, exige login por e-mail (link mágico). No modo demonstração, libera direto. */
export function AuthGate({ children }: { children: React.ReactNode }) {
  if (hasServer) return <ServerGate>{children}</ServerGate>;
  return <SupabaseGate>{children}</SupabaseGate>;
}

/** No servidor próprio: uma senha de administrador. */
function ServerGate({ children }: { children: React.ReactNode }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    fetch('/api/me', { cache: 'no-store' }).then((r) => setOk(r.ok)).catch(() => setOk(false));
  }, []);
  if (ok === null) return <div className="flex min-h-dvh items-center justify-center text-muted-fg">Carregando…</div>;
  if (!ok) return <PasswordLogin onDone={() => setOk(true)} />;
  return <>{children}</>;
}

function PasswordLogin({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!pw) return setError('Digite a senha.');
    setBusy(true);
    setError('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) }).catch(() => null);
    setBusy(false);
    if (r?.ok) return onDone();
    const msg = r ? (await r.json().catch(() => null))?.error : null;
    setError(msg || 'Não deu para entrar. Tente de novo.');
  }
  return (
    <div className="flex min-h-dvh items-center justify-center bg-primary p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-fg"><Sparkles size={22} /></span>
          <span className="font-display text-xl font-bold">LuxeClean</span>
        </div>
        <label className="label" htmlFor="pw">Senha</label>
        <input id="pw" type="password" autoComplete="current-password" className="input" value={pw} onChange={(e) => { setPw(e.target.value); setError(''); }} />
        {error && <p className="mt-2 text-sm text-bad">{error}</p>}
        <button className="btn-primary mt-4 w-full" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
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
