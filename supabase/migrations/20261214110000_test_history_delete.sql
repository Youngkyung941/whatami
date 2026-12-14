-- 보관함 삭제 기능 (2026-12-14 실장님 피드백)
-- 본인 기록만 삭제할 수 있게 grant + RLS 정책 추가
grant delete on public.test_history to authenticated;

drop policy if exists test_history_delete_own on public.test_history;
create policy test_history_delete_own on public.test_history
  for delete to authenticated
  using (auth.uid() = user_id);
