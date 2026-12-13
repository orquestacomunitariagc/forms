create table if not exists public.respuestas_registro_coro_infantil (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    guardian_name text not null,
    guardian_relationship text not null,
    guardian_dni text not null,
    guardian_phone text not null,
    guardian_email text not null,
    emergency_phone text,
    guardian2_name text,
    guardian2_relationship text,
    guardian2_dni text,
    guardian2_phone text,
    guardian2_email text,
    child_name text not null,
    child_dni text,
    birth_date date not null,
    choir_experience boolean not null,
    choirs_participated text,
    medical_notes text,
    other_observations text,
    authorization_accepted boolean not null default true,
    data_protection_accepted boolean not null default true
);

alter table public.respuestas_registro_coro_infantil enable row level security;

drop policy if exists respuestas_registro_coro_infantil_insert on public.respuestas_registro_coro_infantil;
create policy respuestas_registro_coro_infantil_insert
    on public.respuestas_registro_coro_infantil
    for insert to anon, authenticated
    with check (true);

drop policy if exists respuestas_registro_coro_infantil_admin_select on public.respuestas_registro_coro_infantil;
create policy respuestas_registro_coro_infantil_admin_select
    on public.respuestas_registro_coro_infantil
    for select to authenticated
    using (public.es_admin());

grant usage on schema public to anon, authenticated;
grant insert on public.respuestas_registro_coro_infantil to anon, authenticated;
grant select on public.respuestas_registro_coro_infantil to authenticated;

insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values (
    'registro_coro_infantil',
    'Registro Coro Infantil',
    'Formulario de registro para los integrantes admitidos en el Coro Infantil.',
    false,
    'group',
    'El plazo de este formulario está cerrado.'
)
on conflict (slug) do nothing;
