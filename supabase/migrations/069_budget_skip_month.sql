-- Budget: skip a bill for one month.
--
-- A month's bills are their own rows (Carry forward copies them from the month before), so skipping is a state of that
-- month's row, next to planned and paid. A skipped bill counts nowhere that month (to pay, paid, overdue, coming up,
-- category totals, Today) and still carries forward as a planned bill into the next month. Deleting the row instead
-- would stop Carry forward from finding it.
--
-- This only widens the allowed values; no row changes. Idempotent.

alter table public.planly_budget_entries
  drop constraint if exists planly_budget_entries_allocation_status_check;
alter table public.planly_budget_entries
  add constraint planly_budget_entries_allocation_status_check
  check (allocation_status in ('planned','paid','skipped'));

comment on column public.planly_budget_entries.allocation_status is
  'Manual allocation state: planned, paid, or skipped (not paid this month on purpose).';
