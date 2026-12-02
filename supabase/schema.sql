-- Neighbour reports for the SampaiMana demo. Run in the Supabase SQL editor.
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  spot text not null check (char_length(spot) <= 20),
  band text not null check (band in ('buku_lali', 'lutut', 'pinggang', 'dada', 'kepala')),
  source text not null default 'resident' check (source in ('resident', 'judge'))
);

alter table public.reports enable row level security;

-- Explicit grants, so this works even when "Grant API access to new tables automatically"
-- is turned off. The policies below still decide which rows can be read or added.
grant select, insert on public.reports to anon, authenticated;

-- Demo policy: anyone with the anon key can read and add reports, nobody can edit or delete.
-- Before a real pilot, require sign-in and rate-limit inserts.
create policy "read reports" on public.reports for select using (true);
create policy "add reports" on public.reports for insert with check (true);

alter publication supabase_realtime add table public.reports;
