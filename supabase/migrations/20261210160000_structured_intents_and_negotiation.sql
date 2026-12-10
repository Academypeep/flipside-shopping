alter table public.requests
  add column if not exists intent_type text not null default 'GOODS_SOURCING'
    check (intent_type in ('GOODS_SOURCING', 'ERRAND_DELIVERY', 'SERVICE_TASK', 'CASH_PLUS_TRADE')),
  add column if not exists initial_offer_amount numeric(12, 2) not null default 0
    check (initial_offer_amount >= 0),
  add column if not exists has_trade_sweetener boolean not null default false,
  add column if not exists trade_sweetener_desc text
    check (trade_sweetener_desc is null or char_length(trade_sweetener_desc) <= 250),
  add column if not exists deadline_at timestamptz;

alter table public.requests
  add constraint requests_initial_offer_within_budget
  check (initial_offer_amount <= budget_amount);

alter table public.messages
  add column if not exists message_type text not null default 'text'
    check (message_type in ('text', 'counter_offer')),
  add column if not exists metadata jsonb not null default '{}'::jsonb
    check (
      jsonb_typeof(metadata) = 'object'
      and octet_length(metadata::text) <= 8192
    );

create or replace function public.enforce_offer_request_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_owner_id uuid;
  request_budget numeric(12, 2);
  request_state public.request_status;
  current_user_id uuid := auth.uid();
begin
  if current_user_id is not null and new.seller_id <> current_user_id then
    raise exception 'Offer seller must match the authenticated user' using errcode = '42501';
  end if;

  select r.owner_id, r.budget_amount, r.status
    into request_owner_id, request_budget, request_state
    from public.requests r
   where r.id = new.request_id
   for update;

  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if request_state <> 'open' then
    raise exception 'Request is no longer open' using errcode = '55000';
  end if;
  if request_owner_id = new.seller_id then
    raise exception 'Request owners cannot submit offers' using errcode = '42501';
  end if;
  if new.amount > request_budget then
    raise exception 'Offer exceeds the request budget ceiling' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_offer_request_terms() from public, anon, authenticated;
drop trigger if exists enforce_offer_request_terms on public.offers;
create trigger enforce_offer_request_terms
  before insert or update of request_id, seller_id, amount on public.offers
  for each row execute function public.enforce_offer_request_terms();

create or replace function public.enforce_message_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_budget numeric(12, 2);
  request_currency text;
  counter_amount numeric;
begin
  if octet_length(new.metadata::text) > 8192 then
    raise exception 'Message metadata is too large' using errcode = '23514';
  end if;

  if new.message_type = 'text' then
    if new.metadata <> '{}'::jsonb then
      raise exception 'Text messages cannot include structured metadata' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.message_type <> 'counter_offer'
     or new.metadata - array['amount', 'currency', 'acceptsTrade', 'tradeTerms', 'estimatedDeliveryAt'] <> '{}'::jsonb then
    raise exception 'Unsupported structured message data' using errcode = '23514';
  end if;
  if jsonb_typeof(new.metadata -> 'amount') is distinct from 'number' then
    raise exception 'Counter-offer amount must be a number' using errcode = '23514';
  end if;

  counter_amount := (new.metadata ->> 'amount')::numeric;
  if counter_amount <= 0 or counter_amount > 9999999999.99 then
    raise exception 'Counter-offer amount is outside the supported range' using errcode = '23514';
  end if;

  if new.metadata ? 'currency'
     and (jsonb_typeof(new.metadata -> 'currency') is distinct from 'string'
       or new.metadata ->> 'currency' !~ '^[A-Z]{3}$') then
    raise exception 'Counter-offer currency is invalid' using errcode = '23514';
  end if;
  if new.metadata ? 'acceptsTrade'
     and jsonb_typeof(new.metadata -> 'acceptsTrade') is distinct from 'boolean' then
    raise exception 'Trade acceptance must be a boolean' using errcode = '23514';
  end if;
  if new.metadata ? 'tradeTerms'
     and (jsonb_typeof(new.metadata -> 'tradeTerms') is distinct from 'string'
       or char_length(new.metadata ->> 'tradeTerms') > 250) then
    raise exception 'Trade terms are invalid' using errcode = '23514';
  end if;
  if new.metadata ? 'estimatedDeliveryAt'
     and jsonb_typeof(new.metadata -> 'estimatedDeliveryAt') not in ('string', 'null') then
    raise exception 'Delivery estimate is invalid' using errcode = '23514';
  end if;
  if jsonb_typeof(new.metadata -> 'estimatedDeliveryAt') = 'string' then
    begin
      perform (new.metadata ->> 'estimatedDeliveryAt')::timestamptz;
    exception when others then
      raise exception 'Delivery estimate is invalid' using errcode = '23514';
    end;
  end if;

  select r.budget_amount, r.currency
    into request_budget, request_currency
    from public.conversations c
    join public.requests r on r.id = c.request_id
   where c.id = new.conversation_id;

  if not found then
    raise exception 'Conversation request not found' using errcode = 'P0002';
  end if;
  if counter_amount > request_budget then
    raise exception 'Counter-offer exceeds the request budget ceiling' using errcode = '23514';
  end if;
  if new.metadata ? 'currency' and new.metadata ->> 'currency' <> request_currency then
    raise exception 'Counter-offer currency does not match the request' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_message_terms() from public, anon, authenticated;
drop trigger if exists enforce_message_terms on public.messages;
create trigger enforce_message_terms
  before insert or update of message_type, metadata, conversation_id on public.messages
  for each row execute function public.enforce_message_terms();

create or replace function public.get_request_offer_counts(request_ids uuid[])
returns table (request_id uuid, offer_count bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, count(o.id)
  from public.requests r
  left join public.offers o
    on o.request_id = r.id
   and o.status = 'pending'
  where r.id = any(coalesce(request_ids, '{}'::uuid[]))
    and r.status in ('open', 'completed')
  group by r.id;
$$;

grant execute on function public.get_request_offer_counts(uuid[]) to anon, authenticated;

create or replace function public.accept_marketplace_offer(
  target_request_id uuid,
  target_offer_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  request_owner_id uuid;
  current_request_status public.request_status;
  current_offer_status public.offer_status;
begin
  if current_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select r.owner_id, r.status
    into request_owner_id, current_request_status
    from public.requests r
   where r.id = target_request_id
   for update;

  if not found then
    raise exception 'Request not found' using errcode = 'P0002';
  end if;
  if request_owner_id <> current_user_id then
    raise exception 'Only the requester can accept an offer' using errcode = '42501';
  end if;
  if current_request_status <> 'open' then
    raise exception 'Request is no longer open' using errcode = '55000';
  end if;

  select o.status
    into current_offer_status
    from public.offers o
   where o.id = target_offer_id
     and o.request_id = target_request_id
   for update;

  if not found or current_offer_status <> 'pending' then
    raise exception 'Offer is unavailable' using errcode = '55000';
  end if;

  update public.offers
     set status = case when id = target_offer_id then 'accepted'::public.offer_status
                       else 'declined'::public.offer_status
                  end
   where request_id = target_request_id
     and status = 'pending';

  update public.requests
     set status = 'matched',
         updated_at = now()
   where id = target_request_id;
end;
$$;

grant execute on function public.accept_marketplace_offer(uuid, uuid) to authenticated;
