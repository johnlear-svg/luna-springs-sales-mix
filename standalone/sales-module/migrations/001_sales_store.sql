-- Idempotent sales persistence for the /sales homepage module.
create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists sales_weeks (
  id text primary key,
  name text not null,
  week_date text not null,
  saved_at timestamptz not null default now(),
  payload jsonb not null
);

create index if not exists sales_weeks_week_date_idx on sales_weeks (week_date);

create table if not exists sales_year_store (
  id text primary key,
  period text not null default 'Feb–Nov',
  years jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into sales_year_store (id, period, years)
values ('default', 'Feb–Nov', '{}'::jsonb)
on conflict (id) do nothing;
