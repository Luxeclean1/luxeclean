# LuxeClean — controle de recebimentos (Fase 1)

Web app simples para controlar os recebimentos de clientes. Funciona no celular, pode ser instalado como app (PWA) e no computador vira um painel.

## O que já funciona
- Tela **Resumo**: o que entra hoje (ou "Nada hoje"), aviso de atrasados, card único Mês/30 dias com quanto falta receber, e quanto já entrou (7 dias, 30 dias, quinzenas).
- Tela **Pagamentos**: atrasados, hoje, próximos 5 e 7 dias, com os botões de cada recebimento.
- Botões **Recebi** (com confete e opção de desfazer), **Não recebi** e **Adiar** (+1 dia, +3 dias ou uma data).
- Ao confirmar, a próxima data é calculada sozinha a partir do **vencimento** (pagar atrasado não empurra o calendário).
- Frequências: diário, a cada X dias, semanal, quinzenal (15 dias) e mensal no dia X (dia 31 cai no último dia dos meses menores).
- **Clientes**: busca, cadastro, edição, pausar/reativar e exclusão. Ao reativar, os períodos pausados são pulados.
- **Calendário** mensal com bolinhas na cor de cada cliente. **Histórico** só do que foi recebido: busca por nome, um mês por vez, uma linha por cliente (tocar abre as datas).
- **Cobrar no WhatsApp**: abre o wa.me com a mensagem pronta.
- Dois lembretes por dia (manhã e tarde, horário de Londres) nos dias com recebimento, quando o app está aberto.
- Conferência do número de WhatsApp enquanto digita (arruma o 0 do começo e o +44). Modo escuro. Moedas R$, £ e US$.

## Rodar no computador
```bash
npm install
npm run dev      # abre em http://localhost:3000
npm test         # testes do cálculo de datas
```
Sem configurar nada, o app abre no **modo demonstração**: os dados de exemplo ficam salvos só no navegador.

## Colocar no ar no VPS (com WhatsApp automático)
Tudo roda no seu VPS, em contêineres próprios, sem mexer no que já existe lá:
app + banco PostgreSQL + Evolution API (WhatsApp por QR code).

1. No painel da Hostinger, abra o **terminal do VPS** (Browser terminal) e cole:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/Luxeclean1/luxeclean/main/deploy/install.sh | bash
   ```
2. No fim aparecem o **endereço** (http://IP:porta) e a **senha**. Guarde a senha.
3. No app: **Ajustes → Seu WhatsApp** (o número que RECEBE os lembretes) → **Conectar pelo QR code**
   e escaneie com o celular do número REMETENTE (WhatsApp → Aparelhos conectados).
4. Toque em **Enviar teste agora**. A partir daí, nos horários da manhã e da tarde, chegam as perguntas:
   responda **1** (recebi), **2** (não recebi) ou **3** (adiar 1 dia), e o app se atualiza sozinho.

Para atualizar depois: rode o mesmo comando de novo. As senhas ficam em `/opt/luxeclean/.env` (nunca vão para o GitHub).

## Ligar o banco de dados (Supabase)
1. Crie um projeto em supabase.com.
2. No SQL Editor, rode o arquivo `supabase/schema.sql` (cria as tabelas `clients`, `payments` e `settings`, com segurança por usuário).
3. Em Authentication → URL Configuration, coloque o endereço do seu site em "Site URL".
4. Copie `.env.example` para `.env.local` e preencha `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Project Settings → API).
5. Reinicie o app: aparece o login por e-mail (link mágico) e os dados passam a ficar no banco.

## Publicar
- **Vercel**: importe o repositório, adicione as duas variáveis acima e publique.
- **Hostinger**: publique como site Node.js (`npm run build` e `npm start`) com as mesmas variáveis.

## Como o WhatsApp está montado
O envio fica em `lib/server/evolution.ts` (Evolution API). Trocar por Meta Cloud API ou Z-API mexe só nesse arquivo. Lembretes: `lib/server/reminders.ts` (roda a cada minuto). Respostas 1/2/3: `app/api/whatsapp/webhook`.

## Estrutura
- `app/`: as telas (Hoje, clientes, calendario, historico, config)
- `components/`: cards, formulário, menu
- `lib/schedule.ts`: regras de datas e frequência
- `lib/data.tsx`: ações (receber, adiar, pausar…)
- `lib/store.ts`: modo demonstração ou Supabase
- `supabase/schema.sql`: banco de dados
