-- Budget: the days pay actually arrived (Dec 2026).
--
-- New column public.planly_budget_scopes.actual_paydays (a list of dates, empty by default). A budget month starts on
-- the payday worked out from month_start_day (migration 062: that day, or the Friday before when it falls on a
-- Saturday, Sunday or Monday). When pay arrives earlier still, as at Christmas, the owner taps "Paid? Start <month>"
-- and the app keeps that day here; a kept day up to 10 days before the worked-out payday then starts the month
-- instead, so the month runs from the real payday. Entries keep their real dates; the app only groups them
-- differently.
-- Who can change it: the same as month_start_day. The existing update policy on planly_budget_scopes limits updates to
-- the scope's owner, and for a Household budget only while they own the Household, so Laki sees the Household's
-- paydays but only the Household owner can change them. No data is changed. Safe to run more than once.

alter table public.planly_budget_scopes
  add column if not exists actual_paydays date[] not null default '{}'::date[];

-- A flat list of at most 120 dates (ten years of early paydays) with no empty entries.
alter table public.planly_budget_scopes drop constraint if exists planly_budget_scopes_actual_paydays_check;
alter table public.planly_budget_scopes
  add constraint planly_budget_scopes_actual_paydays_check
  check (cardinality(actual_paydays) <= 120
         and coalesce(array_ndims(actual_paydays), 1) = 1
         and array_position(actual_paydays, null) is null);

comment on column public.planly_budget_scopes.actual_paydays is
  'Days pay actually arrived when earlier than the payday worked out from month_start_day; each starts its budget month.';
