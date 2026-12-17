/**
 * Evolution API (WhatsApp por QR code), rodando no mesmo servidor.
 * Isolado aqui para dar para trocar de provedor depois.
 */
const BASE = (process.env.EVOLUTION_URL || 'http://evolution:8080').replace(/\/$/, '');
const KEY = process.env.EVOLUTION_API_KEY || '';
export const INSTANCE = process.env.EVOLUTION_INSTANCE || 'luxeclean';

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', apikey: KEY, ...(init.headers || {}) },
    cache: 'no-store',
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const err = new Error(`Evolution ${res.status} em ${path}`) as Error & { status: number; data: unknown };
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data as T;
}

export function webhookUrl() {
  const base = (process.env.APP_INTERNAL_URL || 'http://app:3000').replace(/\/$/, '');
  return `${base}/api/whatsapp/webhook?token=${encodeURIComponent(process.env.WEBHOOK_TOKEN || '')}`;
}

export type WaState = 'open' | 'connecting' | 'close' | 'missing';

export async function state(): Promise<WaState> {
  try {
    const r = await call<{ instance?: { state?: string } }>(`/instance/connectionState/${INSTANCE}`);
    const s = r?.instance?.state;
    return s === 'open' || s === 'connecting' ? s : 'close';
  } catch (e) {
    if ((e as { status?: number }).status === 404) return 'missing';
    throw e;
  }
}

/** Cria a conexão (se ainda não existe) e devolve o QR code em imagem base64. */
export async function connect(): Promise<{ qr: string | null; pairingCode: string | null }> {
  const s = await state();
  if (s === 'missing') {
    await call('/instance/create', {
      method: 'POST',
      body: JSON.stringify({
        instanceName: INSTANCE,
        integration: 'WHATSAPP-BAILEYS',
        qrcode: true,
        groupsIgnore: true,
        alwaysOnline: false,
        readMessages: false,
        webhook: { url: webhookUrl(), byEvents: false, base64: false, events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'] },
      }),
    });
  } else {
    await setWebhook().catch(() => undefined);
  }
  const r = await call<{ base64?: string; pairingCode?: string; code?: string }>(`/instance/connect/${INSTANCE}`);
  return { qr: r?.base64 ?? null, pairingCode: r?.pairingCode ?? null };
}

export async function setWebhook() {
  await call(`/webhook/set/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({ webhook: { enabled: true, url: webhookUrl(), byEvents: false, base64: false, events: ['MESSAGES_UPSERT', 'CONNECTION_UPDATE'] } }),
  });
}

export async function logout() {
  await call(`/instance/logout/${INSTANCE}`, { method: 'DELETE' }).catch(() => undefined);
}

/** Manda texto e devolve o id da mensagem (para ligar a resposta à pergunta). */
export async function sendText(number: string, text: string): Promise<string | null> {
  const r = await call<{ key?: { id?: string } }>(`/message/sendText/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({ number, text }),
  });
  return r?.key?.id ?? null;
}

/** Manda uma enquete (opções para tocar) e devolve o id da mensagem. */
export async function sendPoll(number: string, name: string, values: string[]): Promise<string | null> {
  const r = await call<{ key?: { id?: string } }>(`/message/sendPoll/${INSTANCE}`, {
    method: 'POST',
    body: JSON.stringify({ number, name, selectableCount: 1, values }),
  });
  return r?.key?.id ?? null;
}

/** Número do celular conectado (o remetente), quando dá para saber. */
export async function ownerNumber(): Promise<string | null> {
  try {
    const r = await call<Array<{ ownerJid?: string; name?: string }>>(`/instance/fetchInstances?instanceName=${INSTANCE}`);
    const jid = Array.isArray(r) ? r[0]?.ownerJid : null;
    return jid ? jid.split('@')[0] : null;
  } catch {
    return null;
  }
}
