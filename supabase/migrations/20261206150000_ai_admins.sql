-- whatami.kr — 관리자(테스트) 계정은 AI를 횟수 제한 없이 써요
-- 1) ai_admins: 관리자 계정 목록. 정책 없음 = 서버(service role)만 읽고 써요.
--    계정 추가는 SQL 편집기에서 (계정 id는 저장소에 두지 않아요):
--      insert into public.ai_admins (user_id, note) values ('<auth.users id>', '메모');
-- 2) ai_reserve: 로그인한 사람이 관리자면 하루 무료 횟수와 전체 상한을 건너뛰고 kind 'admin'으로 기록해요.
--    관리자 사용은 전체 무료 상한(kind 'free')에 세지 않아요. 로그인하지 않으면 일반 한도 그대로예요.

create table if not exists public.ai_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table public.ai_admins enable row level security;
revoke all on table public.ai_admins from anon, authenticated;

alter table public.ai_usage drop constraint if exists ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('free', 'paid', 'admin'));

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
  -- 관리자(테스트) 계정: 한도 없이 따로 기록
  if p_user_id is not null and exists (select 1 from public.ai_admins a where a.user_id = p_user_id) then
    insert into public.ai_usage (day, kind, who, user_id, tool)
    values (d, 'admin', left(p_who, 80), p_user_id, left(p_tool, 30))
    returning id into new_id;
    return jsonb_build_object('ok', true, 'id', new_id, 'admin', true);
  end if;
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
