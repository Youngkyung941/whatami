-- 2026-12-08 표 권한 바로잡기
--
-- 이 프로젝트는 public 표를 만들 때 읽기·쓰기 권한이 자동으로 붙지 않는다
-- (기본 권한이 REFERENCES·TRIGGER·TRUNCATE뿐). 그래서 그동안 이런 일이 403으로 막혀 있었다.
--   - 사주·테스트의 '내 기록에 저장' (test_history insert) → "저장에 실패했어요"
--   - 내 기록 페이지의 목록과 지갑 잔액 조회 (test_history, wallets select)
--   - AI 함수의 사용량 마무리 기록 (ai_usage update)과 관리자 확인 (ai_admins select)
-- 표마다 RLS 정책은 이미 있으니, 쓰는 일에 필요한 권한만 준다.

-- 서버(Edge Function의 service_role 키): RLS를 건너뛰는 서버 전용 키
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

-- 로그인한 사람: RLS 정책(auth.uid() = user_id) 덕분에 자기 것만 보고 쓴다
grant select, insert on public.test_history to authenticated;
grant select on public.wallets to authenticated;
