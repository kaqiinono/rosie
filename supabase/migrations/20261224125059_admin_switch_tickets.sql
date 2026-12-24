-- The random decryption key stays in the browser's HttpOnly cookie.
create table public.admin_switch_tickets (
  ticket_hash text primary key check (ticket_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references public.user_parent_pins(user_id) on delete cascade,
  pin_version timestamptz not null,
  encrypted_refresh text not null check (length(encrypted_refresh) between 39 and 4096),
  failures smallint not null default 0 check (failures between 0 and 4),
  expires_at timestamptz not null default (now() + interval '90 days')
);
create index admin_switch_tickets_user_idx on public.admin_switch_tickets(user_id);
create index admin_switch_tickets_expiry_idx on public.admin_switch_tickets(expires_at);
alter table public.admin_switch_tickets enable row level security;
revoke all on public.admin_switch_tickets from public, anon, authenticated;
grant select, insert, update, delete on public.admin_switch_tickets to service_role;

-- Serialize concurrent attempts on the same browser ticket. A changed PIN,
-- a successful exchange and the fifth failure all invalidate the ticket.
create function public.consume_admin_switch_ticket(
  p_user_id uuid, p_ticket_hash text, p_pin_version timestamptz, p_matched boolean
) returns table (remaining_attempts integer, encrypted_refresh text)
language plpgsql security invoker set search_path = '' as $$
declare
  ticket public.admin_switch_tickets%rowtype;
begin
  select t.* into ticket from public.admin_switch_tickets t
  where t.ticket_hash = p_ticket_hash and t.user_id = p_user_id for update;
  if not found then return; end if;

  if ticket.expires_at <= clock_timestamp() or ticket.pin_version is distinct from p_pin_version
    or not exists (select 1 from public.user_parent_pins p
      where p.user_id = p_user_id and p.updated_at = ticket.pin_version) then
    delete from public.admin_switch_tickets where ticket_hash = p_ticket_hash;
    return;
  end if;

  if p_matched or ticket.failures = 4 then
    delete from public.admin_switch_tickets where ticket_hash = p_ticket_hash;
  else
    update public.admin_switch_tickets set failures = ticket.failures + 1
    where ticket_hash = p_ticket_hash;
  end if;
  return query select
    case when p_matched then null::integer else 4 - ticket.failures end,
    case when p_matched then ticket.encrypted_refresh else null::text end;
end;
$$;
revoke all on function public.consume_admin_switch_ticket(uuid, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.consume_admin_switch_ticket(uuid, text, timestamptz, boolean) to service_role;
notify pgrst, 'reload schema';
