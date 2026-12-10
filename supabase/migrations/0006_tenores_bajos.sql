-- =============================================================================
-- 0006 · Convocatoria Tenores y Bajos
-- =============================================================================
-- Formulario público para recoger datos de contacto, registro vocal y
-- compromiso de asistencia a los ensayos. Idempotente: puede aplicarse varias
-- veces.
-- =============================================================================

create table if not exists public.respuestas_tenores_bajos (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    email text not null,
    phone text not null,
    voice_type text not null
        check (voice_type in ('Tenor', 'Bajo', 'No lo sé')),
    -- true = ha cantado antes en otro coro o agrupación vocal.
    previous_choir_experience boolean not null,
    -- true = se compromete a asistir con regularidad.
    -- false = no puede comprometerse y debe explicar el motivo.
    attendance_commitment boolean not null,
    attendance_justification text,
    comments text,
    data_protection_accepted boolean not null default true,
    constraint respuestas_tenores_bajos_justification_check check (
        attendance_commitment
        or (attendance_justification is not null and btrim(attendance_justification) <> '')
    )
);

create index if not exists respuestas_tenores_bajos_created_at_idx
    on public.respuestas_tenores_bajos (created_at desc);

-- -----------------------------------------------------------------------------
-- RLS: cualquiera puede enviar la ficha; solo administración puede leerla.
-- -----------------------------------------------------------------------------
alter table public.respuestas_tenores_bajos enable row level security;

drop policy if exists respuestas_tenores_bajos_insert on public.respuestas_tenores_bajos;
create policy respuestas_tenores_bajos_insert
    on public.respuestas_tenores_bajos
    for insert
    to anon, authenticated
    with check (true);

drop policy if exists respuestas_tenores_bajos_admin_select on public.respuestas_tenores_bajos;
create policy respuestas_tenores_bajos_admin_select
    on public.respuestas_tenores_bajos
    for select
    to authenticated
    using (public.es_admin());

grant usage on schema public to anon, authenticated;
grant insert on public.respuestas_tenores_bajos to anon, authenticated;
grant select on public.respuestas_tenores_bajos to authenticated;

-- -----------------------------------------------------------------------------
-- Configuración del formulario.
-- Se crea cerrado a propósito: actívalo desde admin.html cuando hayas revisado
-- el encabezado y el horario de ensayos.
-- -----------------------------------------------------------------------------
insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values (
    'tenores_bajos',
    'Convocatoria Tenores y Bajos',
    'Ficha de participación para tenores y bajos: datos de contacto, tipo de voz y compromiso de asistencia a los ensayos.',
    false,
    'public',
    'El plazo de esta convocatoria está cerrado. Contacta con la OCGC si necesitas más información.'
)
on conflict (slug) do nothing;
