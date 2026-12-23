'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, BellRing, KeyRound, LogOut, MessageCircle, Moon, Send, Sunrise, Sunset } from 'lucide-react';
import { PhoneField } from '@/components/PhoneField';
import { checkPhone } from '@/lib/phone';
import { useData } from '@/lib/data';
import { askPermission, notificationsSupported, notifyNow } from '@/lib/notify';
import { forecast } from '@/lib/forecast';
import { money } from '@/lib/schedule';
import { hasServer, hasSupabase, supabase } from '@/lib/store';
import { WhatsAppConnect } from '@/components/WhatsAppConnect';
import { PinSetup } from '@/components/PinSetup';
import { Sheet } from '@/components/ui';
import { InstallApp } from '@/components/InstallApp';
import type { Settings } from '@/lib/types';

export default function SettingsPage() {
  const { settings, saveSettings, ready, toast, clients, payments, today } = useData();
  const [s, setS] = useState<Settings>(settings);
  const [perm, setPerm] = useState<string>('default');

  useEffect(() => {
    setS(settings);
  }, [settings]);
  useEffect(() => {
    setPerm(notificationsSupported() ? Notification.permission : 'unsupported');
  }, []);

  if (!ready) return null;

  const dueToday = forecast(clients, payments, today, 0).filter((e) => e.date <= today);
  const reminderLines = dueToday.length
    ? dueToday.map((e, i) => `${i + 1}. ${e.client.name}: ${money(e.amount, e.currency)}${e.kind === 'late' ? ' (atrasado)' : ''}`)
    : ['Nenhum recebimento para hoje.'];
  const reminderText = [
    '💰 LuxeClean · lembrete de teste',
    `Recebimentos para conferir hoje (${today.split('-').reverse().slice(0, 2).join('/')}):`,
    ...reminderLines,
    '',
    'Na Fase 2 você vai responder: 1 = Recebi | 2 = Não recebi | 3 = Adiar',
  ].join('\n');
  const notifBody = dueToday.length
    ? `Você tem ${dueToday.length} ${dueToday.length === 1 ? 'recebimento' : 'recebimentos'} para confirmar hoje.`
    : 'Teste: nenhum recebimento para hoje.';
  const testNotification = async () => {
    const ok = await notifyNow('LuxeClean', notifBody);
    setPerm(notificationsSupported() ? Notification.permission : 'unsupported');
    toast(ok ? { text: 'Notificação enviada', tone: 'success' } : { text: 'O navegador bloqueou a notificação', tone: 'danger' });
  };

  const update = (patch: Partial<Settings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveSettings(next);
  };

  return (
    <div className="max-w-2xl">
      <h1 className="mb-5 text-3xl font-bold">Ajustes</h1>

      <InstallApp />

      <div className="card mb-4 space-y-5 p-5">
        <Row icon={<Bell size={20} />} title="Notificações" text={perm === 'granted' ? 'Ativadas: o app avisa no dia de cada recebimento.' : perm === 'denied' ? 'Bloqueadas no navegador. Libere nas configurações do site.' : perm === 'unsupported' ? 'Este navegador não tem notificações. No iPhone, instale o app na tela de início primeiro.' : 'Receba um aviso no dia de cada recebimento.'}>
          {perm === 'default' && (
            <button className="btn-primary py-2" onClick={async () => setPerm(await askPermission())}>Ativar</button>
          )}
          {perm === 'granted' && (
            <motion.button whileTap={{ scale: 0.92 }} className="btn-ghost shrink-0 px-3 py-2" onClick={testNotification}>
              <BellRing size={16} /> Testar
            </motion.button>
          )}
        </Row>

        <div>
          <span className="label">Lembretes do dia</span>
          <p className="-mt-1 mb-3 text-xs text-muted-fg">Nos dias em que algum cliente paga, você recebe 2 avisos. Horário de Londres (UK).</p>
          <div className="grid grid-cols-2 gap-3">
            {([
              { key: 'reminder_time', label: 'Manhã', icon: <Sunrise size={16} /> },
              { key: 'reminder_time_pm', label: 'Tarde', icon: <Sunset size={16} /> },
            ] as const).map((r) => (
              <motion.label key={r.key} whileTap={{ scale: 0.98 }} className="flex cursor-pointer flex-col gap-1 rounded-2xl bg-accent p-3 ring-1 ring-line transition focus-within:ring-2 focus-within:ring-hl/50">
                <span className="flex items-center gap-1.5 text-xs font-bold text-muted-fg">{r.icon} {r.label}</span>
                <input
                  type="time"
                  className="w-full min-w-0 bg-transparent font-display text-base font-bold tabular-nums outline-none sm:text-xl"
                  value={s[r.key]}
                  onChange={(e) => e.target.value && update({ [r.key]: e.target.value } as Partial<Settings>)}
                  aria-label={`Lembrete da ${r.label.toLowerCase()}`}
                />
              </motion.label>
            ))}
          </div>
          {s.reminder_time >= s.reminder_time_pm && (
            <p className="mt-2 text-xs font-bold text-warn">O lembrete da manhã está depois do da tarde. Confira os horários.</p>
          )}
        </div>

        <Row icon={<Moon size={20} />} title="Modo escuro" text="Mais confortável à noite.">
          <button
            role="switch"
            aria-checked={s.dark_mode}
            aria-label="Modo escuro"
            onClick={() => update({ dark_mode: !s.dark_mode })}
            className={`relative h-8 w-14 rounded-full transition ${s.dark_mode ? 'bg-primary' : 'bg-muted-fg/30'}`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-card transition-all ${s.dark_mode ? 'left-7' : 'left-1'}`} />
          </button>
        </Row>
      </div>

      <div className="card mb-4 space-y-3 p-5">
        <Row icon={<MessageCircle size={20} />} title="WhatsApp automático" text={hasServer ? 'Nos horários acima, chega no seu WhatsApp uma enquete por recebimento. Você toca em Sim, Não ou Adiar e o app registra sozinho.' : 'Fase 2: nos horários acima, o sistema pergunta no seu WhatsApp se você recebeu. Ainda não está ligado.'} />
        <PhoneField
          id="mywa"
          label="Seu WhatsApp"
          initial={s.admin_whatsapp ? checkPhone(s.admin_whatsapp).display : ''}
          onValid={(v) => {
            if ((s.admin_whatsapp ?? null) === v) return;
            update({ admin_whatsapp: v });
            toast({ text: v ? 'Número salvo' : 'Número removido', tone: 'success' });
          }}
        />
        {hasServer ? (
          <WhatsAppConnect />
        ) : s.admin_whatsapp && checkPhone(s.admin_whatsapp).status !== 'invalid' ? (
          <motion.a
            whileTap={{ scale: 0.97 }}
            href={`https://wa.me/${s.admin_whatsapp}?text=${encodeURIComponent(reminderText)}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-soft transition hover:brightness-95"
          >
            <Send size={16} /> Enviar lembrete de teste para mim
          </motion.a>
        ) : (
          <p className="text-xs text-muted-fg">Salve seu número para testar o lembrete no WhatsApp.</p>
        )}
      </div>

      {hasServer && <PinCard />}

      {(hasSupabase || hasServer) && (
        <div className="card p-5">
          <button className="btn-ghost w-full" onClick={() => (hasServer ? fetch('/api/logout', { method: 'POST' }).then(() => window.location.reload()) : supabase().auth.signOut())}>
            <LogOut size={18} /> Sair
          </button>
        </div>
      )}

    </div>
  );
}

function PinCard() {
  const [open, setOpen] = useState(false);
  return (
    <div className="card mb-4 p-5">
      <Row icon={<KeyRound size={18} />} title="PIN de acesso" text="Os números que você digita para entrar">
        <button className="btn-ghost shrink-0" onClick={() => setOpen(true)}>Trocar</button>
      </Row>
      <Sheet open={open} onClose={() => setOpen(false)} title="Trocar PIN">
        {open && <PinSetup needCurrent onDone={() => setOpen(false)} onCancel={() => setOpen(false)} />}
      </Sheet>
    </div>
  );
}

function Row({ icon, title, text, children }: { icon: React.ReactNode; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted-fg">{text}</p>
      </div>
      {children}
    </div>
  );
}
