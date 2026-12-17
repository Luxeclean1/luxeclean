'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Loader2, LogOut, QrCode, Send, Smartphone, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useData } from '@/lib/data';
import { checkPhone } from '@/lib/phone';

type State = 'open' | 'connecting' | 'close' | 'missing' | 'offline' | 'loading';

/**
 * Fase 2: conecta o WhatsApp remetente (Evolution API no servidor) lendo um QR code,
 * mostra se está ligado e manda um teste de verdade para o seu número.
 */
export function WhatsAppConnect() {
  const { settings, toast } = useData();
  const [state, setState] = useState<State>('loading');
  const [number, setNumber] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState<'' | 'qr' | 'test' | 'out'>('');
  const qrTimer = useRef<ReturnType<typeof setInterval>>();

  const refresh = useCallback(async () => {
    const r = await fetch('/api/whatsapp/status', { cache: 'no-store' }).then((x) => x.json()).catch(() => ({ state: 'offline' }));
    setState(r.state);
    setNumber(r.number ?? null);
    if (r.state === 'open') setQr(null);
    return r.state as State;
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // enquanto o QR está na tela, confere a cada 3s se já conectou
  useEffect(() => {
    if (!qr) return;
    const t = setInterval(async () => {
      if ((await refresh()) === 'open') toast({ text: 'WhatsApp conectado', tone: 'success' });
    }, 3000);
    return () => clearInterval(t);
  }, [qr, refresh, toast]);

  const getQr = useCallback(async () => {
    setBusy('qr');
    const r = await fetch('/api/whatsapp/connect', { method: 'POST' }).then((x) => x.json()).catch(() => ({ error: 'Sem resposta do servidor.' }));
    setBusy('');
    if (r.error) return toast({ text: r.error, tone: 'danger' });
    if (r.qr) setQr(r.qr);
    else refresh();
  }, [refresh, toast]);

  // o QR do WhatsApp vence em ~40s: renova sozinho
  useEffect(() => {
    clearInterval(qrTimer.current);
    if (qr) qrTimer.current = setInterval(getQr, 35_000);
    return () => clearInterval(qrTimer.current);
  }, [qr, getQr]);

  async function test() {
    setBusy('test');
    const r = await fetch('/api/whatsapp/test', { method: 'POST' }).then((x) => x.json()).catch(() => ({ error: 'Sem resposta do servidor.' }));
    setBusy('');
    toast(r.error ? { text: r.error, tone: 'danger' } : { text: 'Mensagem enviada. Olhe o seu WhatsApp', tone: 'success' });
  }
  async function disconnect() {
    setBusy('out');
    await fetch('/api/whatsapp/disconnect', { method: 'POST' }).catch(() => null);
    setBusy('');
    setQr(null);
    refresh();
  }

  const same = number && settings.admin_whatsapp && number.endsWith(settings.admin_whatsapp.slice(-10));

  return (
    <div className="rounded-2xl bg-accent p-4">
      <div className="flex items-center gap-3">
        <span className="relative flex h-3 w-3">
          {state === 'open' && <motion.span className="absolute inset-0 rounded-full bg-ok" animate={{ scale: [1, 2.2], opacity: [0.6, 0] }} transition={{ duration: 1.6, repeat: Infinity }} />}
          <span className={`relative h-3 w-3 rounded-full ${state === 'open' ? 'bg-ok' : state === 'offline' ? 'bg-bad' : 'bg-muted-fg/40'}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">
            {state === 'loading' ? 'Verificando…' : state === 'open' ? 'WhatsApp remetente conectado' : state === 'offline' ? 'Serviço do WhatsApp fora do ar' : 'WhatsApp remetente não conectado'}
          </p>
          <p className="text-xs text-muted-fg">
            {state === 'open' && number ? `Envia pelo número ${checkPhone(number).display}` : state === 'offline' ? 'O servidor não respondeu. Tente de novo em instantes.' : 'É o número que vai MANDAR os lembretes (não o seu).'}
          </p>
        </div>
        {state === 'open' ? <CheckCircle2 className="text-ok" size={22} /> : state === 'offline' ? <WifiOff className="text-bad" size={20} /> : <Smartphone className="text-muted-fg" size={20} />}
      </div>

      {same && <p className="mt-3 rounded-xl bg-warn-soft px-3 py-2 text-xs font-bold text-warn">O remetente é o mesmo número que recebe. Use outro número para mandar, senão as mensagens não chegam.</p>}

      <AnimatePresence initial={false}>
        {qr && state !== 'open' && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
              <motion.img initial={{ scale: 0.9 }} animate={{ scale: 1 }} src={qr} alt="QR code para conectar o WhatsApp" className="h-56 w-56 rounded-2xl bg-white p-2" />
              <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                <li>Pegue o celular do <b>número remetente</b>.</li>
                <li>Abra o WhatsApp → <b>Aparelhos conectados</b>.</li>
                <li>Toque em <b>Conectar um aparelho</b> e aponte para este código.</li>
                <li className="text-muted-fg">O código se renova sozinho. Quando conectar, esta tela avisa.</li>
              </ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-4 flex flex-wrap gap-2">
        {state !== 'open' ? (
          <motion.button whileTap={{ scale: 0.96 }} onClick={getQr} disabled={busy === 'qr' || state === 'loading'} className="btn-primary flex-1">
            {busy === 'qr' ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />} {qr ? 'Gerar outro código' : 'Conectar pelo QR code'}
          </motion.button>
        ) : (
          <>
            <motion.button whileTap={{ scale: 0.96 }} onClick={test} disabled={busy === 'test' || !settings.admin_whatsapp} className="btn flex-1 bg-[#25D366] text-white hover:brightness-95">
              {busy === 'test' ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Enviar teste agora
            </motion.button>
            <motion.button whileTap={{ scale: 0.96 }} onClick={disconnect} disabled={busy === 'out'} className="btn-ghost">
              <LogOut size={16} /> Desconectar
            </motion.button>
          </>
        )}
      </div>
      {state === 'open' && !settings.admin_whatsapp && <p className="mt-2 text-xs font-bold text-warn">Salve o seu número acima para receber os lembretes.</p>}
    </div>
  );
}
