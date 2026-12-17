'use client';

/**
 * Fase 1: notificação do navegador (PWA) no dia do recebimento.
 * Funciona quando o app é aberto (ou está aberto) no dia. O aviso com o app
 * totalmente fechado depende de um servidor de push, que entra na Fase 2.
 */
export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function askPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  return Notification.requestPermission();
}

export { londonHM } from './notify-time';
import { londonHM } from './notify-time';

/**
 * Dois lembretes por dia (manhã e tarde). Avisa uma vez por horário, quando ele já passou.
 * Se o app abrir depois dos dois horários, avisa só uma vez (o mais recente).
 */
export async function notifyDueSlots(today: string, slots: string[], title: string, body: string) {
  if (!notificationsSupported() || Notification.permission !== 'granted') return;
  const now = londonHM();
  const passed = slots.filter((t) => t && t <= now);
  if (!passed.length) return;
  const keys = passed.map((t) => `luxeclean:notified:${today}:${t}`);
  try {
    if (localStorage.getItem(keys[keys.length - 1])) return;
    keys.forEach((k) => localStorage.setItem(k, '1'));
  } catch {
    /* sem armazenamento: segue */
  }
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (reg) await reg.showNotification(title, { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: `hoje-${passed[passed.length - 1]}` });
  else new Notification(title, { body, icon: '/icon-192.png' });
}

/** Mostra uma notificação agora (botão "Testar"). Devolve false se o navegador não deixar. */
export async function notifyNow(title: string, body: string): Promise<boolean> {
  if (!notificationsSupported()) return false;
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
  if (perm !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
    if (reg) await reg.showNotification(title, { body, icon: '/icon-192.png', tag: 'teste' });
    else new Notification(title, { body, icon: '/icon-192.png' });
    return true;
  } catch {
    return false;
  }
}
