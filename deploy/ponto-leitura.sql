-- Acesso SÓ DE LEITURA do LuxeClean ao sistema de ponto. Não altera tabelas nem regras existentes.
-- Cria: um usuário, um esquema próprio e uma visão com os pagamentos e o nome de cada pessoa.
-- A senha chega pela variável :senha (deploy/conectar-ponto.sh); nunca fica em arquivo do repositório.
-- Para desfazer: drop schema luxeclean_leitura cascade; drop role luxeclean_leitura;
\set ON_ERROR_STOP on
select 'create role luxeclean_leitura login' where not exists (select 1 from pg_roles where rolname = 'luxeclean_leitura') \gexec
alter role luxeclean_leitura with login password :'senha';
alter role luxeclean_leitura set default_transaction_read_only = on;
create schema if not exists luxeclean_leitura;
create or replace view luxeclean_leitura.pagamentos as
  select p.user_id, coalesce(nullif(trim(pr.name), ''), 'Sem nome') as nome, p.hours, p.amount, p.paid_at
    from public.payments p
    left join public.profiles pr on pr.id = p.user_id;
grant usage on schema luxeclean_leitura to luxeclean_leitura;
grant select on luxeclean_leitura.pagamentos to luxeclean_leitura;
