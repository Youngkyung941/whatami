-- 2026-12-07 조각 가격 바꾸기: 1조각 330원 → 490원, 1복구름 990원 그대로.
-- 그래서 복구름·조각 바꾸는 비율도 1복구름 = 3조각 → 1복구름 = 2조각(980원)으로 바꿔요.
-- (3조각 그대로 두면 990원짜리 복구름 1개로 1,470원어치 조각을 받게 돼요.)
-- 바뀌는 곳: exchange_currency(직접 바꾸기), wallet_spend_for(모자랄 때 서로 메워 쓰기).
-- 권한(grant/revoke)과 search_path는 create or replace라 그대로 남아요.

create or replace function public.exchange_currency(p_user_id uuid, p_direction text)
returns table(balance integer, fragments integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_balance integer;
  v_fragments integer;
begin
  if auth.uid() is distinct from p_user_id then
    raise exception 'not your wallet';
  end if;
  select w.balance, w.fragments into v_balance, v_fragments
    from public.wallets w where w.user_id = p_user_id for update;
  if v_balance is null then
    raise exception 'wallet not found';
  end if;
  if p_direction = 'to_fragments' then
    if v_balance < 1 then raise exception 'not enough clouds'; end if;
    v_balance := v_balance - 1;
    v_fragments := v_fragments + 2;
  elsif p_direction = 'to_clouds' then
    if v_fragments < 2 then raise exception 'not enough fragments'; end if;
    v_fragments := v_fragments - 2;
    v_balance := v_balance + 1;
  else
    raise exception 'invalid direction';
  end if;
  update public.wallets w
     set balance = v_balance, fragments = v_fragments
   where w.user_id = p_user_id;
  return query select v_balance, v_fragments;
end;
$function$;

-- 잔액 쓰기 (서버 전용). 1복구름 = 2조각으로 서로 메워 써요.
--  clouds 요청: 복구름이 모자라면 조각 2개당 1복구름으로 대신 내요.
--  fragments 요청: 조각이 모자라면 복구름 1개를 조각 2개로 깨서 내요.
create or replace function public.wallet_spend_for(p_user_id uuid, p_currency text, p_amount integer, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_bal int; v_frag int; d_bal int := 0; d_frag int := 0; v_need int; v_break int;
begin
  if p_user_id is null then raise exception 'wallet_spend: no user'; end if;
  if p_currency not in ('clouds', 'fragments') then raise exception 'wallet_spend: bad currency'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 5 then raise exception 'wallet_spend: bad amount'; end if;

  select w.balance, w.fragments into v_bal, v_frag
    from public.wallets w where w.user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_wallet');
  end if;

  if p_currency = 'clouds' then
    if v_bal >= p_amount then
      d_bal := -p_amount;
    elsif v_frag >= p_amount * 2 then
      d_frag := -p_amount * 2;
    else
      return jsonb_build_object('ok', false, 'reason', 'insufficient', 'balance', v_bal, 'fragments', v_frag);
    end if;
  else
    if v_frag >= p_amount then
      d_frag := -p_amount;
    else
      v_need := p_amount - v_frag;
      v_break := ceil(v_need / 2.0)::int;
      if v_bal < v_break then
        return jsonb_build_object('ok', false, 'reason', 'insufficient', 'balance', v_bal, 'fragments', v_frag);
      end if;
      d_bal := -v_break;
      d_frag := v_break * 2 - p_amount;
    end if;
  end if;

  update public.wallets w
     set balance = w.balance + d_bal, fragments = w.fragments + d_frag, updated_at = now()
   where w.user_id = p_user_id;
  insert into public.wallet_ledger (user_id, delta_clouds, delta_fragments, reason)
  values (p_user_id, d_bal, d_frag, left(coalesce(p_reason, ''), 60));

  return jsonb_build_object('ok', true, 'balance', v_bal + d_bal, 'fragments', v_frag + d_frag,
                            'spent_clouds', -d_bal, 'spent_fragments', -d_frag);
end;
$function$;
