-- whatami.kr — AI 이용 횟수 기록(ai_usage)은 1년 보관 후 지워요 (개인정보처리방침 제5조)
-- 매일 새벽 4시(한국 시간, UTC 19시)에 1년 넘은 줄을 지워요.
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'whatami_ai_usage_retention';
select cron.schedule(
  'whatami_ai_usage_retention',
  '0 19 * * *',
  $$delete from public.ai_usage where created_at < now() - interval '1 year'$$
);
