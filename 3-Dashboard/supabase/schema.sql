-- Goudboek: volledige database in één keer.
-- Uitvoeren in Supabase > SQL Editor > New query > plakken > Run. Veilig om opnieuw uit te voeren.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

-- ===== trades =====
create table if not exists public.trades (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_date       date not null,
  pnl_cents        integer not null check (pnl_cents between -1000000000 and 1000000000),
  breakeven        boolean not null default false,
  note             text check (note is null or char_length(note) <= 1000),
  source           text not null default 'manual' check (source in ('manual', 'auto')),
  account          text check (account is null or char_length(account) <= 80),
  instrument       text check (instrument is null or char_length(instrument) <= 60),
  direction        text check (direction is null or direction in ('long', 'short')),
  contracts        integer check (contracts is null or contracts > 0),
  entry_time       timestamptz,
  exit_time        timestamptz,
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  entry_price      numeric,
  exit_price       numeric,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint trades_breakeven_check check (not breakeven or pnl_cents <> 0)
);
create index if not exists trades_user_date_idx on public.trades (user_id, trade_date);
create unique index if not exists trades_auto_unique_idx
  on public.trades (account, instrument, exit_time, entry_time, entry_price, exit_price, contracts) where source = 'auto';

drop trigger if exists trades_set_updated_at on public.trades;
create trigger trades_set_updated_at before update on public.trades for each row execute function public.set_updated_at();

alter table public.trades enable row level security;
alter table public.trades force row level security;
revoke all on public.trades from anon;
grant select, insert, update, delete on public.trades to authenticated;

drop policy if exists trades_select_own on public.trades;
create policy trades_select_own on public.trades for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists trades_insert_own on public.trades;
create policy trades_insert_own on public.trades for insert to authenticated with check (user_id = (select auth.uid()) and source = 'manual');
drop policy if exists trades_update_own on public.trades;
create policy trades_update_own on public.trades for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists trades_delete_own on public.trades;
create policy trades_delete_own on public.trades for delete to authenticated using (user_id = (select auth.uid()));

-- Automatische trades (van NinjaTrader via n8n) kun je als gebruiker niet aanmaken, wijzigen of wissen.
-- Alleen de notitie en de screenshots mag je aanpassen. Zo kan niemand vals spelen met zijn resultaten.
create or replace function public.guard_auto_trades()
returns trigger language plpgsql set search_path = public as $$
declare rol text := coalesce(auth.role(), '');
begin
  if rol not in ('authenticated', 'anon') then return coalesce(new, old); end if;
  if tg_op = 'INSERT' then
    if new.source <> 'manual' then raise exception 'Automatische trades kunnen alleen door de coach worden toegevoegd.'; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.source = 'auto' then raise exception 'Een automatische trade kan niet worden verwijderd.'; end if;
    return old;
  end if;
  if old.source = 'auto' or new.source <> old.source then
    if (to_jsonb(new) - 'note' - 'updated_at') is distinct from (to_jsonb(old) - 'note' - 'updated_at') then
      raise exception 'Een automatische trade kan niet worden gewijzigd, alleen de notitie en de afbeeldingen.';
    end if;
  end if;
  return new;
end; $$;
drop trigger if exists trades_guard_auto on public.trades;
create trigger trades_guard_auto before insert or update or delete on public.trades for each row execute function public.guard_auto_trades();

-- ===== screenshots =====
create table if not exists public.trade_images (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trade_id   uuid not null references public.trades (id) on delete cascade,
  image_path text not null check (char_length(image_path) between 1 and 300),
  position   integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists trade_images_trade_idx on public.trade_images (trade_id, position);
alter table public.trade_images enable row level security;
alter table public.trade_images force row level security;
revoke all on public.trade_images from anon;
grant select, insert, update, delete on public.trade_images to authenticated;
drop policy if exists trade_images_rows_select_own on public.trade_images;
create policy trade_images_rows_select_own on public.trade_images for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists trade_images_rows_insert_own on public.trade_images;
create policy trade_images_rows_insert_own on public.trade_images for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.trades t where t.id = trade_id and t.user_id = (select auth.uid())));
drop policy if exists trade_images_rows_delete_own on public.trade_images;
create policy trade_images_rows_delete_own on public.trade_images for delete to authenticated using (user_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trade-images', 'trade-images', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists trade_images_select_own on storage.objects;
create policy trade_images_select_own on storage.objects for select to authenticated
  using (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists trade_images_insert_own on storage.objects;
create policy trade_images_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists trade_images_delete_own on storage.objects;
create policy trade_images_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'trade-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===== lopende trades (live, gevuld door de bridge/coach) =====
create table if not exists public.live_positions (
  id               text primary key,          -- bijv. account|instrument
  user_id          uuid not null references auth.users (id) on delete cascade,
  account          text not null,
  instrument       text not null,
  direction        text not null check (direction in ('long', 'short')),
  contracts        integer not null check (contracts > 0),
  entry_price      numeric,
  unrealized_cents integer not null default 0,
  opened_at        timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.live_positions enable row level security;
alter table public.live_positions force row level security;
revoke all on public.live_positions from anon;
grant select on public.live_positions to authenticated;
drop policy if exists live_select_own on public.live_positions;
create policy live_select_own on public.live_positions for select to authenticated using (user_id = (select auth.uid()));

-- ===== coach-gesprek =====
create table if not exists public.coach_messages (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role       text not null check (role in ('assistant', 'user')),
  kind       text not null check (kind in ('trade', 'live', 'chat')),
  body       text not null check (char_length(body) <= 4000),
  trade_id   uuid references public.trades (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists coach_messages_user_idx on public.coach_messages (user_id, created_at desc);
alter table public.coach_messages enable row level security;
alter table public.coach_messages force row level security;
revoke all on public.coach_messages from anon;
grant select, insert, delete on public.coach_messages to authenticated;
drop policy if exists coach_select_own on public.coach_messages;
create policy coach_select_own on public.coach_messages for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists coach_insert_own on public.coach_messages;
create policy coach_insert_own on public.coach_messages for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists coach_delete_own on public.coach_messages;
create policy coach_delete_own on public.coach_messages for delete to authenticated using (user_id = (select auth.uid()));

-- ===== live updates aanzetten =====
do $$
begin
  begin alter publication supabase_realtime add table public.trades; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.live_positions; exception when duplicate_object then null; end;
end $$;
