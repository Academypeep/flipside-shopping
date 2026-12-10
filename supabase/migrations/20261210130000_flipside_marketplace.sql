create extension if not exists pgcrypto;

do $$
begin
  create type public.request_status as enum ('open', 'matched', 'completed', 'cancelled');
exception
  when duplicate_object then null;
end
$$;

do $$
begin
  create type public.offer_status as enum ('pending', 'accepted', 'declined', 'withdrawn');
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  created_at timestamptz not null default now()
);

create table if not exists public.requests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  category text not null check (category in ('Electronics', 'Home & Living', 'Fashion', 'Vehicles', 'Services')),
  location text not null check (char_length(location) between 2 and 100),
  budget_amount numeric(12, 2) not null check (budget_amount > 0),
  currency text not null default 'KES' check (currency ~ '^[A-Z]{3}$'),
  description text check (description is null or char_length(description) <= 500),
  status public.request_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  notes text check (notes is null or char_length(notes) <= 500),
  status public.offer_status not null default 'pending',
  created_at timestamptz not null default now(),
  unique (request_id, seller_id)
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  offer_id uuid not null unique references public.offers (id) on delete cascade,
  requester_id uuid not null references auth.users (id) on delete cascade,
  seller_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (id, requester_id, seller_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists requests_public_feed_idx on public.requests (status, created_at desc);
create index if not exists requests_owner_idx on public.requests (owner_id, created_at desc);
create index if not exists offers_request_idx on public.offers (request_id, created_at desc);
create index if not exists conversations_participants_idx on public.conversations (requester_id, seller_id);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Neighbor'
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.requests enable row level security;
alter table public.offers enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "Public can read open and completed requests" on public.requests;
create policy "Public can read open and completed requests"
  on public.requests for select to anon, authenticated
  using (status in ('open', 'completed'));

drop policy if exists "Owners can read all their requests" on public.requests;
create policy "Owners can read all their requests"
  on public.requests for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Authenticated users can create requests" on public.requests;
create policy "Authenticated users can create requests"
  on public.requests for insert to authenticated
  with check (owner_id = (select auth.uid()) and status = 'open');

drop policy if exists "Owners can update their requests" on public.requests;
create policy "Owners can update their requests"
  on public.requests for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "Owners can delete their requests" on public.requests;
create policy "Owners can delete their requests"
  on public.requests for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Participants can read offers" on public.offers;
create policy "Participants can read offers"
  on public.offers for select to authenticated
  using (
    seller_id = (select auth.uid())
    or exists (
      select 1 from public.requests r
      where r.id = request_id and r.owner_id = (select auth.uid())
    )
  );

drop policy if exists "Authenticated sellers can submit offers" on public.offers;
create policy "Authenticated sellers can submit offers"
  on public.offers for insert to authenticated
  with check (
    seller_id = (select auth.uid())
    and exists (
      select 1 from public.requests r
      where r.id = request_id
        and r.status = 'open'
        and r.owner_id <> (select auth.uid())
    )
  );

drop policy if exists "Conversation participants can read conversations" on public.conversations;
create policy "Conversation participants can read conversations"
  on public.conversations for select to authenticated
  using (
    requester_id = (select auth.uid())
    or seller_id = (select auth.uid())
  );

drop policy if exists "Offer participants can create conversations" on public.conversations;
create policy "Offer participants can create conversations"
  on public.conversations for insert to authenticated
  with check (
    (requester_id = (select auth.uid()) or seller_id = (select auth.uid()))
    and exists (
      select 1
      from public.offers o
      join public.requests r on r.id = o.request_id
      where o.id = conversations.offer_id
        and o.request_id = conversations.request_id
        and o.seller_id = conversations.seller_id
        and r.owner_id = conversations.requester_id
        and conversations.requester_id <> conversations.seller_id
    )
  );

drop policy if exists "Conversation participants can read messages" on public.messages;
create policy "Conversation participants can read messages"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (
          c.requester_id = (select auth.uid())
          or c.seller_id = (select auth.uid())
        )
    )
  );

drop policy if exists "Participants can send messages" on public.messages;
create policy "Participants can send messages"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (
          c.requester_id = (select auth.uid())
          or c.seller_id = (select auth.uid())
        )
    )
  );

grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.requests to authenticated;
grant select on public.requests to anon;
grant select, insert on public.offers to authenticated;
grant select, insert on public.conversations to authenticated;
grant select, insert on public.messages to authenticated;
