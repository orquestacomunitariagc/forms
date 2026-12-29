-- =============================================================================
-- 0015 · Pruebas de Coro
-- =============================================================================
-- Formulario público para recoger datos de contacto, registro vocal,
-- experiencia previa, compromiso de asistencia y consentimiento RGPD.
-- Idempotente: puede aplicarse varias veces.
-- =============================================================================

create table if not exists public.pruebas_coro (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    email text not null,
    phone text not null,
    voice_type text not null,
    -- true = ha cantado antes en otro coro o agrupación vocal.
    previous_choir_experience boolean not null,
    -- true = se compromete a asistir con regularidad.
    -- false = no puede comprometerse y debe explicar el motivo.
    attendance_commitment boolean not null,
    attendance_justification text,
    comments text,
    data_protection_accepted boolean not null
);

-- Ajustar las restricciones también si la tabla ya existía de una versión anterior.
alter table public.pruebas_coro
    drop constraint if exists respuestas_tenores_bajos_justification_check;
alter table public.pruebas_coro
    drop constraint if exists pruebas_coro_voice_type_check;
alter table public.pruebas_coro
    add constraint pruebas_coro_voice_type_check
    check (voice_type in ('Alto', 'Soprano', 'Tenor', 'Bajo', 'No lo sé'));

alter table public.pruebas_coro
    drop constraint if exists pruebas_coro_justification_check;
alter table public.pruebas_coro
    add constraint pruebas_coro_justification_check check (
        attendance_commitment
        or (attendance_justification is not null and btrim(attendance_justification) <> '')
    );

alter table public.pruebas_coro
    alter column data_protection_accepted drop default;

create index if not exists pruebas_coro_created_at_idx
    on public.pruebas_coro (created_at desc);

-- -----------------------------------------------------------------------------
-- RLS: cualquiera puede enviar la ficha; solo administración puede leerla.
-- -----------------------------------------------------------------------------
alter table public.pruebas_coro enable row level security;

drop policy if exists pruebas_coro_insert on public.pruebas_coro;
create policy pruebas_coro_insert
    on public.pruebas_coro
    for insert to anon, authenticated
    with check (true);

drop policy if exists pruebas_coro_admin_select on public.pruebas_coro;
create policy pruebas_coro_admin_select
    on public.pruebas_coro
    for select to authenticated
    using (public.es_admin());

grant usage on schema public to anon, authenticated;
grant insert on public.pruebas_coro to anon, authenticated;
grant select on public.pruebas_coro to authenticated;

insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values (
    'pruebas_coro',
    'Pruebas de Coro',
    'Formulario de inscripción a las pruebas de coro.',
    false,
    'public',
    'El plazo de este formulario está cerrado.'
)
on conflict (slug) do nothing;
