-- Paisa Planner · update 7: speed-ups flagged by Supabase's performance advisor
-- Run once in Supabase → SQL Editor (after v6.sql). Safe to run again. Changes no data, and who can see what stays the same.
-- Optional: the app works without it. It matters once there are many families.

-- 1. Security rules read the signed-in user once per query instead of once per row.
--    Same rules as before; only auth.uid() becomes (select auth.uid()).
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select
  using (id = (select auth.uid()) or id in (select user_id from public.family_members where family_id = public.my_family()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists push_read_own on public.push_subscriptions;
create policy push_read_own on public.push_subscriptions for select using (user_id = (select auth.uid()));

drop policy if exists docs_insert on public.docs;
create policy docs_insert on public.docs for insert with check (
  created_by = (select auth.uid()) and (
    public.my_role(family_id) in ('owner','admin')
    or (public.my_role(family_id) = 'member' and col in ('tx','bills','log','trash'))
  ));

drop policy if exists docs_update on public.docs;
create policy docs_update on public.docs for update
  using (
    public.my_role(family_id) in ('owner','admin')
    or (public.my_role(family_id) = 'member' and (col in ('bills','log') or (col in ('tx','trash') and created_by = (select auth.uid()))))
  )
  with check (
    public.my_role(family_id) in ('owner','admin')
    or (public.my_role(family_id) = 'member' and col in ('tx','bills','log','trash'))
  );

-- 2. Indexes on the columns that point at people, so deleting an account or family stays fast.
create index if not exists docs_created_by_idx on public.docs (created_by);
create index if not exists docs_updated_by_idx on public.docs (updated_by);
create index if not exists families_owner_id_idx on public.families (owner_id);
create index if not exists invites_invited_by_idx on public.invites (invited_by);

-- 3. Record that this update ran (the app only needs 5 or higher).
create or replace function public.paisa_schema_version() returns int language sql stable set search_path = '' as $$ select 7 $$;
grant execute on function public.paisa_schema_version() to anon, authenticated;
