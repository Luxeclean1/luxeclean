'use client';

import { useEffect, useState } from 'react';

/** Modo de rotas por "#" (só para a prévia publicada como página única). No app normal fica desligado. */
export const HASH_ROUTER = process.env.NEXT_PUBLIC_HASH_ROUTER === '1';

export function useHash(): string {
  const [h, setH] = useState('');
  useEffect(() => {
    const read = () => setH(window.location.hash.replace('#', ''));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return h;
}

/** Qual filtro abrir na aba Pagamentos quando se chega por um atalho (ex.: card "Atrasados"). */
export const navIntent: { segment: string | null } = { segment: null };
