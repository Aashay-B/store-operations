-- Records what happened to stock on the expiry lists: thrown out, used by Cucina/Catering, sold or put on
-- clearance. Run 202612140001 (profiles and roles) first. One transaction, so a failure changes nothing.
begin;

-- Rows are never changed. A correction is a new row that points at the one it replaces, so the original
-- numbers are kept. The current version of an update is the row that nothing else corrects.
create table public.stock_updates (
  id uuid primary key default gen_random_uuid(),
  corrects uuid unique references public.stock_updates (id),
  count_id uuid references public.store_entries (id) on delete set null, -- the inventory count saved with it
  item_number text not null,
  description text not null,
  aisle text not null,
  department text,
  location text,
  best_before date not null,
  previous_on_hand integer not null,
  on_hand integer not null check (on_hand >= 0),
  thrown_out integer not null check (thrown_out >= 0),
  used_by_kitchen integer not null check (used_by_kitchen >= 0),
  -- Whatever else is missing was sold.
  sold integer not null generated always as (greatest(previous_on_hand - on_hand, 0) - thrown_out - used_by_kitchen) stored,
  clearance_since timestamptz, -- null when not on clearance
  recorded_by uuid references auth.users (id) on delete set null,
  recorded_by_name text not null,
  corrected_by uuid references auth.users (id) on delete set null,
  corrected_by_name text,
  happened_at timestamptz not null, -- when the original update was made; corrections keep it
  created_at timestamptz not null default now(),
  constraint stock_updates_adds_up check (thrown_out + used_by_kitchen <= greatest(previous_on_hand - on_hand, 0))
);
create index stock_updates_happened_at_idx on public.stock_updates (happened_at desc);

-- Everyone who is logged in can read updates. They are only written through the function below.
alter table public.stock_updates enable row level security;
revoke all on public.stock_updates from anon, authenticated;
grant select on public.stock_updates to authenticated;
grant all on public.stock_updates to service_role;
create policy "store users can read stock updates" on public.stock_updates for select to authenticated using (true);

-- Matches item numbers the way the app does (cleanItemNumber and productKey): ignoring invisible
-- characters and the leading zeros that Excel drops.
create function public.batch_item(item_number text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(ltrim(c, '0'), ''), c)
  from (select regexp_replace(regexp_replace(item_number, '[\u0001-\u001F\u007F-\u009F​-‍﻿]', '', 'g'), '^\s+|\s+$', '', 'g') as c) x;
$$;

-- Saves a new count of a batch together with what happened to the missing stock, so the two can't disagree.
-- New update: p_count_id is the batch's latest count. Correction: p_corrects is the update being corrected.
-- Messages raised here are shown to the user as they are.
create function public.record_stock_update(
  p_on_hand integer, p_thrown_out integer, p_used_by_kitchen integer, p_on_clearance boolean,
  p_count_id uuid default null, p_corrects uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles%rowtype;
  source public.store_entries%rowtype;
  original public.stock_updates%rowtype;
  before_count integer;
  is_latest boolean;
  new_count_id uuid;
  was_on_clearance_since timestamptz;
  update_id uuid;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception 'Please sign in again.'; end if;
  if p_on_hand is null or p_thrown_out is null or p_used_by_kitchen is null
    or p_on_hand < 0 or p_thrown_out < 0 or p_used_by_kitchen < 0 then
    raise exception 'Enter whole numbers of 0 or more.';
  end if;

  if p_corrects is not null then
    select * into original from public.stock_updates where id = p_corrects for update;
    if not found then raise exception 'That update no longer exists. Refresh the page.'; end if;
    if me.role <> 'admin' and coalesce(original.corrected_by, original.recorded_by) is distinct from me.id then
      raise exception 'You can only edit your own updates.';
    end if;
    if exists (select 1 from public.stock_updates where corrects = original.id) then
      raise exception 'Someone has already edited this update. Refresh the page to see the latest version.';
    end if;
    p_count_id := original.count_id;
  end if;

  select * into source from public.store_entries where id = p_count_id and kind = 'inventory_cycle' and best_before is not null;
  if found then
    -- One person at a time per batch.
    perform pg_advisory_xact_lock(hashtextextended(public.batch_item(source.item_number) || '|' || source.best_before, 0));
    is_latest := not exists (
      select 1 from public.store_entries e
      where e.kind = 'inventory_cycle' and e.best_before = source.best_before and e.location is not distinct from source.location
        and public.batch_item(e.item_number) = public.batch_item(source.item_number)
        and e.id <> source.id and e.created_at >= source.created_at
    );
  elsif p_corrects is null then
    raise exception 'That count no longer exists. Refresh the page.';
  else
    is_latest := false;
  end if;

  if p_corrects is null then
    if not is_latest then raise exception 'This product has been counted again since you opened it. Refresh the page and try again.'; end if;
    before_count := source.on_hand;
  else
    before_count := original.previous_on_hand;
    if p_on_hand <> original.on_hand and not is_latest then
      raise exception 'This product has been counted again since, so the number on hand can''t be changed here.';
    end if;
  end if;
  if p_thrown_out + p_used_by_kitchen > greatest(before_count - p_on_hand, 0) then
    raise exception 'Thrown out and Cucina/Catering add up to more than the number missing.';
  end if;

  if p_corrects is null or p_on_hand <> original.on_hand then
    -- Counts are stamped by each phone's own clock, so make sure this one still sorts after the last.
    insert into public.store_entries (kind, item_number, description, aisle, department, location, best_before, on_hand, created_at)
      values (source.kind, source.item_number, source.description, source.aisle, source.department, source.location, source.best_before,
        p_on_hand, greatest(now(), source.created_at + interval '1 millisecond'))
      returning id into new_count_id;
  else
    new_count_id := original.count_id;
  end if;

  if p_on_clearance and p_on_hand > 0 then
    if p_corrects is not null then
      was_on_clearance_since := coalesce(original.clearance_since, original.happened_at);
    else
      select u.clearance_since into was_on_clearance_since from public.stock_updates u
      where u.best_before = source.best_before and u.location is not distinct from source.location::text
        and public.batch_item(u.item_number) = public.batch_item(source.item_number)
        and not exists (select 1 from public.stock_updates c where c.corrects = u.id)
      order by u.happened_at desc limit 1;
      was_on_clearance_since := coalesce(was_on_clearance_since, now());
    end if;
  end if;

  if p_corrects is null then
    insert into public.stock_updates (count_id, item_number, description, aisle, department, location, best_before,
        previous_on_hand, on_hand, thrown_out, used_by_kitchen, clearance_since, recorded_by, recorded_by_name, happened_at)
      values (new_count_id, source.item_number, source.description, source.aisle, source.department, source.location::text, source.best_before,
        before_count, p_on_hand, p_thrown_out, p_used_by_kitchen, was_on_clearance_since, me.id, me.username, now())
      returning id into update_id;
  else
    insert into public.stock_updates (corrects, count_id, item_number, description, aisle, department, location, best_before,
        previous_on_hand, on_hand, thrown_out, used_by_kitchen, clearance_since, recorded_by, recorded_by_name, corrected_by, corrected_by_name, happened_at)
      values (original.id, new_count_id, original.item_number, original.description, original.aisle, original.department, original.location, original.best_before,
        before_count, p_on_hand, p_thrown_out, p_used_by_kitchen, was_on_clearance_since, original.recorded_by, original.recorded_by_name, me.id, me.username, original.happened_at)
      returning id into update_id;
  end if;
  return update_id;
end;
$$;
revoke execute on function public.record_stock_update(integer, integer, integer, boolean, uuid, uuid) from public, anon;
grant execute on function public.record_stock_update(integer, integer, integer, boolean, uuid, uuid) to authenticated;

commit;
