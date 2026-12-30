-- Jalankan seluruh isi file ini di Supabase: SQL Editor > New query > Run

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'siswa' check (role in ('guru','siswa'))
);

create table students (
  id uuid primary key default gen_random_uuid(),
  nis text unique not null,
  nama text not null,
  kelas text not null,
  jenis_kelamin text check (jenis_kelamin in ('L','P')),
  email text,
  user_id uuid unique references auth.users(id) on delete set null
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  tanggal date not null,
  status text not null check (status in ('H','S','I','A')),
  unique (student_id, tanggal)
);

create table grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  komponen text not null,
  jenis text not null check (jenis in ('Tugas','Ulangan','PTS','PAS','Lainnya')),
  nilai numeric(5,2) not null check (nilai between 0 and 100),
  unique (student_id, komponen)
);

-- Cek apakah pengguna yang login adalah guru
create or replace function is_guru() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'guru');
$$;

-- Akun baru otomatis jadi siswa dan ditautkan ke data siswa yang emailnya sama
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id) values (new.id);
  update students set user_id = new.id
   where user_id is null and lower(email) = lower(new.email);
  return new;
end; $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function handle_new_user();

-- Row Level Security
alter table profiles   enable row level security;
alter table students   enable row level security;
alter table attendance enable row level security;
alter table grades     enable row level security;

create policy "profil sendiri" on profiles for select using (id = auth.uid());

create policy "guru kelola siswa" on students for all using (is_guru()) with check (is_guru());
create policy "siswa lihat dirinya" on students for select using (user_id = auth.uid());

create policy "guru kelola hadir" on attendance for all using (is_guru()) with check (is_guru());
create policy "siswa lihat hadirnya" on attendance for select
  using (student_id in (select id from students where user_id = auth.uid()));

create policy "guru kelola nilai" on grades for all using (is_guru()) with check (is_guru());
create policy "siswa lihat nilainya" on grades for select
  using (student_id in (select id from students where user_id = auth.uid()));
