'use client';

import { useEffect } from 'react';
import { useHash } from '@/lib/route';
import ClientsPage from '@/app/clientes/page';
import CalendarPage from '@/app/calendario/page';
import HistoryPage from '@/app/historico/page';
import SettingsPage from '@/app/config/page';
import PaymentsPage from '@/app/pagamentos/page';
import EvolutionPage from '@/app/evolucao/page';
import ReportsPage from '@/app/relatorios/page';

export function HashViews({ today }: { today: React.ReactNode }) {
  const h = useHash();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [h]);
  if (h === 'pagamentos') return <PaymentsPage />;
  if (h === 'clientes') return <ClientsPage />;
  if (h === 'calendario') return <CalendarPage />;
  if (h === 'historico') return <HistoryPage />;
  if (h === 'evolucao') return <EvolutionPage />;
  if (h === 'relatorios') return <ReportsPage />;
  if (h === 'config') return <SettingsPage />;
  return <>{today}</>;
}
