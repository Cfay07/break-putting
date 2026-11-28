-- Time practiced: when each set started and was saved. Older sets stay null and count no minutes.
alter table public.team_practice add column if not exists started_at timestamptz;
alter table public.team_practice add column if not exists ended_at timestamptz;

-- Turning off Share my rounds takes your summary back down, so you need to be able to delete your own row.
drop policy if exists team_stats_delete on public.team_stats;
create policy team_stats_delete on public.team_stats for delete using (user_id = auth.uid());
