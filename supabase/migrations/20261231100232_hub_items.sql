-- One row for each shortcut ("s:<id>") and each star ("f:<app>") of a person.
-- A deleted shortcut stays as a row without a value, so that other devices learn of it.
create table public.hub_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[sf]:' and length(key) <= 200),
  value jsonb check (pg_column_size(value) <= 8192),
  changed bigint not null check (changed > 0), -- milliseconds since 1970, by the device's clock
  primary key (user_id, key)
);

-- Nobody without signing in; nobody may delete, since a deletion is a change.
alter table public.hub_items enable row level security;
revoke all on table public.hub_items from anon, authenticated;
grant select, insert, update on table public.hub_items to authenticated;

create policy "People read their own items" on public.hub_items
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "People add their own items" on public.hub_items
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "People change their own items" on public.hub_items
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- The newest change wins, also when a device that was offline sends an old one late.
create function public.hub_items_newest() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  -- A clock that runs ahead must not win for ever.
  new.changed := least(new.changed, (extract(epoch from now()) * 1000)::bigint);
  if tg_op = 'UPDATE' and new.changed < old.changed then
    return null;
  end if;
  return new;
end $$;
revoke all on function public.hub_items_newest() from public, anon, authenticated;

create trigger hub_items_newest before insert or update on public.hub_items
  for each row execute function public.hub_items_newest();
