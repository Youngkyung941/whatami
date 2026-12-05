-- whatami.kr — AI 사용량 기록 + 지갑(복구름·조각) 보안 정리
-- 1) 지갑 잔액은 브라우저에서 직접 못 바꾸게 하고, 검사하는 함수로만 바뀌게 해요.
-- 2) 쓰고 돌려준 기록(wallet_ledger)을 남겨요. 환불·문의 때 근거가 돼요.
-- 3) AI 호출 횟수(ai_usage)를 세서 하루 무료 횟수와 전체 상한을 지켜요.

-- ---------- 1. 지갑 직접 수정 막기 ----------
-- 지금까지는 로그인한 사람이 콘솔에서 자기 잔액을 아무 숫자로 바꿀 수 있었어요.
drop policy if exists wallets_update_own on public.wallets;

-- grant_signup_bonus: 남의 계정 id로 호출하지 못하게 (프로필 덮어쓰기·보너스 악용 방지)
do $$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.grant_signup_bonus(uuid,text,text,text,text)'::regprocedure);
  if position('auth.uid()' in d) > 0 then return; end if;
  d2 := replace(d,
    E'  INSERT INTO public.profiles (id, nickname, avatar_url, provider)',
    E'  IF auth.uid() IS DISTINCT FROM p_user_id THEN\n    RAISE EXCEPTION ''grant_signup_bonus: not your account'';\n  END IF;\n  INSERT INTO public.profiles (id, nickname, avatar_url, provider)');
  if d2 = d then raise exception 'grant_signup_bonus: patch anchor not found'; end if;
  execute d2;
end $$;

-- exchange_currency: 본인 지갑만, 로그인한 사람만
do $$
declare d text; d2 text;
begin
  d := pg_get_functiondef('public.exchange_currency(uuid,text)'::regprocedure);
  if position('auth.uid()' in d) > 0 then return; end if;
  d2 := replace(d,
    E'begin\n  select w.balance, w.fragments',
    E'begin\n  if auth.uid() is distinct from p_user_id then\n    raise exception ''not your wallet'';\n  end if;\n  select w.balance, w.fragments');
  if d2 = d then raise exception 'exchange_currency: patch anchor not found'; end if;
  execute d2;
end $$;
alter function public.exchange_currency(uuid, text) set search_path = public;
revoke execute on function public.exchange_currency(uuid, text) from public, anon;
grant execute on function public.exchange_currency(uuid, text) to authenticated;

-- ---------- 2. 지갑 기록 ----------
create table if not exists public.wallet_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  delta_clouds int not null default 0,
  delta_fragments int not null default 0,
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.wallet_ledger enable row level security;
drop policy if exists wallet_ledger_select_own on public.wallet_ledger;
create policy wallet_ledger_select_own on public.wallet_ledger
  for select to authenticated using ((select auth.uid()) = user_id);
create index if not exists wallet_ledger_user_time on public.wallet_ledger (user_id, created_at desc);

-- 잔액 쓰기 (서버 전용). 1복구름 = 3조각으로 서로 메워 써요.
--  clouds 요청: 복구름이 모자라면 조각 3개당 1복구름으로 대신 내요.
--  fragments 요청: 조각이 모자라면 복구름 1개를 조각 3개로 깨서 내요.
create or replace function public.wallet_spend_for(p_user_id uuid, p_currency text, p_amount int, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
    elsif v_frag >= p_amount * 3 then
      d_frag := -p_amount * 3;
    else
      return jsonb_build_object('ok', false, 'reason', 'insufficient', 'balance', v_bal, 'fragments', v_frag);
    end if;
  else
    if v_frag >= p_amount then
      d_frag := -p_amount;
    else
      v_need := p_amount - v_frag;
      v_break := ceil(v_need / 3.0)::int;
      if v_bal < v_break then
        return jsonb_build_object('ok', false, 'reason', 'insufficient', 'balance', v_bal, 'fragments', v_frag);
      end if;
      d_bal := -v_break;
      d_frag := v_break * 3 - p_amount;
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
$$;

-- 돌려주기 (서버 전용). AI가 실패하면 쓴 만큼 그대로 돌려줘요.
create or replace function public.wallet_refund_for(p_user_id uuid, p_clouds int, p_fragments int, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null then raise exception 'wallet_refund: no user'; end if;
  if coalesce(p_clouds, 0) < 0 or coalesce(p_fragments, 0) < 0
     or coalesce(p_clouds, 0) > 5 or coalesce(p_fragments, 0) > 15 then
    raise exception 'wallet_refund: bad amount';
  end if;
  update public.wallets w
     set balance = w.balance + coalesce(p_clouds, 0),
         fragments = w.fragments + coalesce(p_fragments, 0),
         updated_at = now()
   where w.user_id = p_user_id;
  insert into public.wallet_ledger (user_id, delta_clouds, delta_fragments, reason)
  values (p_user_id, coalesce(p_clouds, 0), coalesce(p_fragments, 0), left('refund:' || coalesce(p_reason, ''), 60));
  return jsonb_build_object('ok', true);
end;
$$;

-- 로그인한 사람이 자기 잔액에서 쓰기 (AI가 아닌 테스트 풀이 열기용)
create or replace function public.spend(p_currency text, p_amount int, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return jsonb_build_object('ok', false, 'reason', 'login');
  end if;
  return public.wallet_spend_for(auth.uid(), p_currency, p_amount, p_reason);
end;
$$;

revoke all on function public.wallet_spend_for(uuid, text, int, text) from public, anon, authenticated;
revoke all on function public.wallet_refund_for(uuid, int, int, text) from public, anon, authenticated;
revoke all on function public.spend(text, int, text) from public, anon;
grant execute on function public.wallet_spend_for(uuid, text, int, text) to service_role;
grant execute on function public.wallet_refund_for(uuid, int, int, text) to service_role;
grant execute on function public.spend(text, int, text) to authenticated;

-- ---------- 3. AI 사용량 ----------
create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day date not null,
  kind text not null check (kind in ('free', 'paid')),
  who text not null,            -- 'u:<user id>' 또는 'ip:<그날의 해시>'
  user_id uuid,
  tool text not null,
  model text,
  input_tokens int,
  output_tokens int,
  status text not null default 'pending'  -- pending / ok / refused / truncated / failed
);
alter table public.ai_usage enable row level security;  -- 정책 없음 = 서버(service role)만 읽고 씀
create index if not exists ai_usage_day_who on public.ai_usage (day, who);
create index if not exists ai_usage_day_kind on public.ai_usage (day, kind);

-- 한 번 쓸 자리를 잡아요. 하루 한도(사람별)와 전체 무료 상한을 같이 검사해요.
-- 'failed'(돈이 안 나간 실패)는 세지 않아요.
create or replace function public.ai_reserve(p_who text, p_user_id uuid, p_tool text, p_kind text,
                                             p_who_limit int, p_global_limit int)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  d date := (now() at time zone 'Asia/Seoul')::date;
  n_who int; n_all int; new_id bigint;
begin
  if p_kind not in ('free', 'paid') then raise exception 'ai_reserve: bad kind'; end if;
  perform pg_advisory_xact_lock(hashtext('whatami_ai_reserve'));
  if p_kind = 'free' then
    select count(*) into n_all from public.ai_usage
     where day = d and kind = 'free' and status <> 'failed';
    if n_all >= p_global_limit then
      return jsonb_build_object('ok', false, 'reason', 'global');
    end if;
  end if;
  select count(*) into n_who from public.ai_usage
   where day = d and who = p_who and kind = p_kind and status <> 'failed';
  if n_who >= p_who_limit then
    return jsonb_build_object('ok', false, 'reason', 'who', 'used', n_who);
  end if;
  insert into public.ai_usage (day, kind, who, user_id, tool)
  values (d, p_kind, left(p_who, 80), p_user_id, left(p_tool, 30))
  returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id, 'left', p_who_limit - n_who - 1);
end;
$$;
revoke all on function public.ai_reserve(text, uuid, text, text, int, int) from public, anon, authenticated;
grant execute on function public.ai_reserve(text, uuid, text, text, int, int) to service_role;
