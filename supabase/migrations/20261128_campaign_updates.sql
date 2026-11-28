-- Sheet D&D: avisos por campanha. Revisar o esquema remoto antes de executar.
-- Pré-requisito assumido e validado abaixo: public.campaigns(id UUID) e
-- public.campaign_members(campaign_id UUID, user_id UUID, role).
-- Esta migration não deve ser executada automaticamente pelo frontend.

begin;

do $preflight$
begin
  if to_regclass('public.campaigns') is null then
    raise exception 'Pré-requisito ausente: public.campaigns';
  end if;
  if to_regclass('public.campaign_members') is null then
    raise exception 'Pré-requisito ausente: public.campaign_members';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'campaigns'
      and column_name = 'id' and udt_name = 'uuid'
  ) then
    raise exception 'Pré-requisito inválido: public.campaigns.id deve ser UUID';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'campaign_members'
      and column_name = 'campaign_id' and udt_name = 'uuid'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'campaign_members'
      and column_name = 'user_id' and udt_name = 'uuid'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'campaign_members'
      and column_name = 'role'
  ) then
    raise exception 'Pré-requisito inválido: campaign_members deve conter campaign_id UUID, user_id UUID e role';
  end if;
  if to_regclass('public.campaign_updates') is not null then
    raise exception 'public.campaign_updates já existe; inspecione-a e adapte a migration em vez de sobrescrever a tabela';
  end if;
end
$preflight$;

create table public.campaign_updates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id),
  author_id uuid not null references auth.users(id),
  author_name text not null default 'Mestre da campanha',
  content text not null check (char_length(content) between 1 and 500 and content ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index campaign_updates_campaign_created_idx
  on public.campaign_updates (campaign_id, created_at desc, id desc);

create function public.guard_campaign_update_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if tg_op = 'INSERT' then
    if new.author_id is distinct from (select auth.uid()) then
      raise exception 'O autor deve corresponder ao usuário autenticado';
    end if;
    select coalesce(
      nullif(pg_catalog.btrim(account.raw_user_meta_data ->> 'display_name'), ''),
      'Mestre da campanha'
    )
    into new.author_name
    from auth.users as account
    where account.id = (select auth.uid());
    new.created_at := pg_catalog.now();
    new.updated_at := new.created_at;
    return new;
  end if;
  if tg_op = 'UPDATE' and (
    new.id is distinct from old.id or
    new.campaign_id is distinct from old.campaign_id or
    new.author_id is distinct from old.author_id or
    new.author_name is distinct from old.author_name or
    new.created_at is distinct from old.created_at
  ) then
    raise exception 'Somente o conteúdo de uma atualização pode ser alterado';
  end if;
  new.updated_at := pg_catalog.now();
  return new;
end
$function$;

create trigger campaign_updates_guard_write
before insert or update on public.campaign_updates
for each row execute function public.guard_campaign_update_write();

alter table public.campaign_updates enable row level security;

create policy campaign_updates_read_members
on public.campaign_updates
for select to authenticated
using (exists (
  select 1
  from public.campaign_members as member
  where member.campaign_id = campaign_updates.campaign_id
    and member.user_id = (select auth.uid())
    and member.role in ('master', 'player')
));

create policy campaign_updates_insert_master
on public.campaign_updates
for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1
    from public.campaign_members as member
    where member.campaign_id = campaign_updates.campaign_id
      and member.user_id = (select auth.uid())
      and member.role = 'master'
  )
);

create policy campaign_updates_update_own_master
on public.campaign_updates
for update to authenticated
using (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.campaign_members as member
    where member.campaign_id = campaign_updates.campaign_id
      and member.user_id = (select auth.uid())
      and member.role = 'master'
  )
)
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.campaign_members as member
    where member.campaign_id = campaign_updates.campaign_id
      and member.user_id = (select auth.uid())
      and member.role = 'master'
  )
);

create policy campaign_updates_delete_own_master
on public.campaign_updates
for delete to authenticated
using (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.campaign_members as member
    where member.campaign_id = campaign_updates.campaign_id
      and member.user_id = (select auth.uid())
      and member.role = 'master'
  )
);

revoke all on public.campaign_updates from anon, authenticated;
grant select on public.campaign_updates to authenticated;
grant insert (campaign_id, author_id, content) on public.campaign_updates to authenticated;
grant update (content) on public.campaign_updates to authenticated;
grant delete on public.campaign_updates to authenticated;
revoke all on function public.guard_campaign_update_write() from public, anon, authenticated;

commit;
