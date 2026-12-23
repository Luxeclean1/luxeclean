'use client';

import { useEffect, useState } from 'react';
import { MoreVertical, Share, SquarePlus, Smartphone, X } from 'lucide-react';
import { Sheet } from '@/components/ui';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// O aviso do Android pode chegar antes da tela montar: guarda aqui.
let saved: PromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    saved = e as PromptEvent;
  });
}

const HIDE_KEY = 'luxeclean:instalar-oculto';

/** Cartão "Instalar no celular". Some quando o app já está instalado ou a tela é de computador. */
export function InstallApp({ dismissible = false }: { dismissible?: boolean }) {
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    let hidden = false;
    try {
      hidden = dismissible && localStorage.getItem(HIDE_KEY) === '1';
    } catch {
      /* sem armazenamento */
    }
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    setShow(!installed && !hidden && window.matchMedia('(pointer: coarse)').matches);
  }, [dismissible]);

  if (!show) return null;

  const install = async () => {
    if (!saved) return setHelp(true);
    await saved.prompt();
    const { outcome } = await saved.userChoice;
    saved = null;
    if (outcome === 'accepted') setShow(false);
  };
  const hide = () => {
    try {
      localStorage.setItem(HIDE_KEY, '1');
    } catch {
      /* sem armazenamento */
    }
    setShow(false);
  };

  const steps = ios
    ? [
        { icon: <Share size={20} />, text: 'No Safari, toque em Compartilhar (quadrado com a seta para cima).' },
        { icon: <SquarePlus size={20} />, text: 'Escolha "Adicionar à Tela de Início".' },
        { icon: <Smartphone size={20} />, text: 'Toque em "Adicionar" e abra pelo ícone LuxeClean.' },
      ]
    : [
        { icon: <MoreVertical size={20} />, text: 'No Chrome, toque nos três pontinhos.' },
        { icon: <SquarePlus size={20} />, text: 'Escolha "Instalar app" ou "Adicionar à tela inicial".' },
        { icon: <Smartphone size={20} />, text: 'Confirme e abra pelo ícone LuxeClean.' },
      ];

  return (
    <div className="card mb-4 flex items-center gap-3 p-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">
        <Smartphone size={20} />
      </span>
      <p className="min-w-0 flex-1 text-sm font-bold">Use como app no celular</p>
      <button className="btn-primary shrink-0 px-4 py-2" onClick={install}>Instalar</button>
      {dismissible && (
        <button className="shrink-0 p-1 text-muted-fg" onClick={hide} aria-label="Não mostrar de novo">
          <X size={18} />
        </button>
      )}
      <Sheet open={help} onClose={() => setHelp(false)} title="Instalar no celular">
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-primary">{s.icon}</span>
              <span className="text-sm">{s.text}</span>
            </li>
          ))}
        </ol>
      </Sheet>
    </div>
  );
}
