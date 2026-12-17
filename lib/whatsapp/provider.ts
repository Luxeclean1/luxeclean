/**
 * Fase 2 (ainda não ativa): envio automático pelo WhatsApp.
 * Cada provedor (Meta Cloud API, Z-API, Evolution API) implementa esta interface,
 * então trocar de provedor é trocar só um arquivo. Nada aqui é simulado:
 * enquanto nenhum provedor estiver configurado, o app usa só o link wa.me.
 */
export interface WhatsAppProvider {
  name: 'meta' | 'zapi' | 'evolution';
  /** Mensagem de texto livre (só dentro da janela de 24h, no caso da Meta). */
  sendText(to: string, body: string): Promise<{ id: string }>;
  /** Mensagem de template aprovado (obrigatória fora da janela de 24h na Meta). */
  sendTemplate(to: string, template: string, params: string[]): Promise<{ id: string }>;
  /** Lê a resposta recebida pelo webhook: "1" = recebi, "2" = não recebi, "3" = adiar. */
  parseIncoming(payload: unknown): { from: string; text: string; replyToId?: string } | null;
}
