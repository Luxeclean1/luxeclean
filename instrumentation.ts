/** Ao ligar o servidor: prepara o banco e confere os lembretes do WhatsApp a cada minuto. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./lib/server/scheduler');
  }
}
