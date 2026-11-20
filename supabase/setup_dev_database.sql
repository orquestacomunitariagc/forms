-- =============================================================================
-- Script Completo de Inicialización: Base de Datos de Desarrollo OCGC
-- =============================================================================
-- Ejecuta este script en el SQL Editor de tu NUEVO proyecto de Supabase (Dev)
-- para crear todas las tablas, índices, permisos y políticas de una sola vez.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. TABLA: form_settings (Control de publicación en vivo)
-- -----------------------------------------------------------------------------
create table if not exists public.form_settings (
    slug text primary key,
    title text not null,
    description text,
    published boolean not null default true,
    closed_message text default 'Este formulario se encuentra cerrado actualmente.',
    access_type text not null default 'public', -- 'public' o 'token'
    updated_at timestamptz not null default now()
);

comment on table public.form_settings is 
    'Estado y configuración de publicación en vivo para cada formulario del portal OCGC.';

insert into public.form_settings (slug, title, description, published, closed_message, access_type)
values
    (
        'asistencia',
        'Ficha de participación',
        'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC (Orquesta y Coro).',
        true,
        'El plazo para completar la ficha de participación de este programa ha finalizado.',
        'public'
    ),
    (
        'ensayos_tarde',
        'Ensayos de tarde',
        'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        true,
        'La encuesta sobre los ensayos de tarde ya ha concluido.',
        'public'
    ),
    (
        'coro_infantil',
        'Inscripción Coro Infantil OCGC',
        'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        true,
        'El periodo de inscripción para las pruebas del Coro Infantil está cerrado.',
        'public'
    ),
    (
        'registro',
        'Registro de Miembro OCGC',
        'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro de la OCGC.',
        true,
        'El formulario de registro no está disponible o requiere una invitación nominal activa.',
        'token'
    )
on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description;

alter table public.form_settings enable row level security;

drop policy if exists "form_settings_select_public" on public.form_settings;
create policy "form_settings_select_public" on public.form_settings
    for select to anon, authenticated using (true);

drop policy if exists "form_settings_insert_auth" on public.form_settings;
create policy "form_settings_insert_auth" on public.form_settings
    for insert to authenticated with check (true);

drop policy if exists "form_settings_update_auth" on public.form_settings;
create policy "form_settings_update_auth" on public.form_settings
    for update to authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select on public.form_settings to anon, authenticated;
grant insert, update on public.form_settings to authenticated;


-- -----------------------------------------------------------------------------
-- 2. TABLA: respuestas_asistencia (Ficha de participación - Orquesta y Coro)
-- -----------------------------------------------------------------------------
create table if not exists public.respuestas_asistencia (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    grupo text not null,
    full_name text not null,
    instrument text not null,
    concert_availability text,
    rehearsal_commitment text,
    absence_dates text,
    observations text
);

create index if not exists respuestas_asistencia_created_at_idx 
    on public.respuestas_asistencia (created_at desc);

alter table public.respuestas_asistencia enable row level security;

-- Inserción pública desde el formulario
drop policy if exists "anon inserta asistencia" on public.respuestas_asistencia;
create policy "anon inserta asistencia" on public.respuestas_asistencia
    for insert to anon with check (true);

drop policy if exists "auth inserta asistencia" on public.respuestas_asistencia;
create policy "auth inserta asistencia" on public.respuestas_asistencia
    for insert to authenticated with check (true);

-- Lectura para administradores autenticados
drop policy if exists "auth lee asistencia" on public.respuestas_asistencia;
create policy "auth lee asistencia" on public.respuestas_asistencia
    for select to authenticated using (true);

grant select on public.respuestas_asistencia to authenticated;
grant insert on public.respuestas_asistencia to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 3. TABLA: respuestas_ensayos_tarde (Ensayos de tarde - Orquesta)
-- -----------------------------------------------------------------------------
create table if not exists public.respuestas_ensayos_tarde (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    instrument text not null,
    available_dates text not null
);

create index if not exists respuestas_ensayos_tarde_created_at_idx 
    on public.respuestas_ensayos_tarde (created_at desc);

alter table public.respuestas_ensayos_tarde enable row level security;

-- Inserción pública
drop policy if exists "anon inserta ensayos tarde" on public.respuestas_ensayos_tarde;
create policy "anon inserta ensayos tarde" on public.respuestas_ensayos_tarde
    for insert to anon with check (true);

drop policy if exists "auth inserta ensayos tarde" on public.respuestas_ensayos_tarde;
create policy "auth inserta ensayos tarde" on public.respuestas_ensayos_tarde
    for insert to authenticated with check (true);

-- Lectura administradores
drop policy if exists "auth lee ensayos tarde" on public.respuestas_ensayos_tarde;
create policy "auth lee ensayos tarde" on public.respuestas_ensayos_tarde
    for select to authenticated using (true);

grant select on public.respuestas_ensayos_tarde to authenticated;
grant insert on public.respuestas_ensayos_tarde to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 4. TABLA: inscripciones_coro_infantil (Coro Infantil)
-- -----------------------------------------------------------------------------
create table if not exists public.inscripciones_coro_infantil (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),

    -- Bloque 1: Adulto responsable
    guardian_name text not null,
    guardian_relationship text not null,
    guardian_phone text not null,
    guardian_email text not null,
    emergency_phone text,

    -- Segundo progenitor o tutor/a legal
    guardian2_name text,
    guardian2_relationship text,
    guardian2_phone text,
    guardian2_email text,

    -- Bloque 2: Aspirante
    child_name text not null,
    birth_date date not null,
    child_age int not null check (child_age between 1 and 18),
    choir_experience boolean not null,
    musical_background text not null,
    medical_notes text,

    -- Bloque 3: Disponibilidad
    audition_slot text not null,
    rehearsal_availability text not null,

    -- Bloque 4: Autorizaciones
    authorization_accepted boolean not null,
    data_protection_accepted boolean not null
);

create index if not exists inscripciones_coro_infantil_created_at_idx 
    on public.inscripciones_coro_infantil (created_at desc);

alter table public.inscripciones_coro_infantil enable row level security;

-- Inserción pública
drop policy if exists "anon inserta inscripciones" on public.inscripciones_coro_infantil;
create policy "anon inserta inscripciones" on public.inscripciones_coro_infantil
    for insert to anon with check (true);

drop policy if exists "auth inserta inscripciones" on public.inscripciones_coro_infantil;
create policy "auth inserta inscripciones" on public.inscripciones_coro_infantil
    for insert to authenticated with check (true);

-- Lectura administradores
drop policy if exists "auth lee inscripciones" on public.inscripciones_coro_infantil;
create policy "auth lee inscripciones" on public.inscripciones_coro_infantil
    for select to authenticated using (true);

grant select on public.inscripciones_coro_infantil to authenticated;
grant insert on public.inscripciones_coro_infantil to anon, authenticated;


-- -----------------------------------------------------------------------------
-- 5. TABLA: form_tokens (Unificada: enlaces de grupo multi-uso y nominales)
-- -----------------------------------------------------------------------------
create table if not exists public.form_tokens (
    id uuid primary key default gen_random_uuid(),
    form_slug text not null,
    token text unique not null,
    token_type text not null default 'group', -- 'group' (multi-uso) | 'nominal' (1 solo uso)
    recipient_name text,                     -- Si es nominal, nombre del destinatario
    description text,                        -- Ej: 'Enlace WhatsApp Orquesta Mayo 2026'
    is_active boolean not null default true,  -- Activado/Desactivado desde administración
    is_used boolean not null default false,   -- Si es nominal: se marca true tras el envío
    usage_count integer not null default 0,  -- Contador de respuestas con este token
    created_at timestamptz not null default now(),
    last_used_at timestamptz
);

create index if not exists idx_form_tokens_lookup on public.form_tokens (token, form_slug);
create index if not exists idx_form_tokens_slug on public.form_tokens (form_slug);

alter table public.form_tokens enable row level security;

drop policy if exists "form_tokens_select_all" on public.form_tokens;
create policy "form_tokens_select_all" on public.form_tokens
    for select to anon, authenticated using (true);

drop policy if exists "form_tokens_update_usage" on public.form_tokens;
create policy "form_tokens_update_usage" on public.form_tokens
    for update to anon, authenticated
    using (true)
    with check (true);

drop policy if exists "form_tokens_admin_all" on public.form_tokens;
create policy "form_tokens_admin_all" on public.form_tokens
    for all to authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select, update on public.form_tokens to anon, authenticated;
grant all on public.form_tokens to authenticated;


-- -----------------------------------------------------------------------------
-- 6. TABLA: miembros_ocgc (Censo oficial / Respuestas del formulario de registro)
-- -----------------------------------------------------------------------------
create table if not exists public.miembros_ocgc (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    dni text,
    email text,
    phone text,
    agrupacion text not null,          -- 'Orquesta', 'Coro', 'Ambas'
    instrumento_cuerda text not null,  -- Ej: 'Violín', 'Soprano', etc.
    birth_date date,
    address text,
    city text,
    postal_code text,
    notes text,
    registered_via_token text,
    created_at timestamptz not null default now()
);

create index if not exists idx_miembros_ocgc_agrupacion on public.miembros_ocgc (agrupacion, instrumento_cuerda);

alter table public.miembros_ocgc enable row level security;

drop policy if exists "miembros_ocgc_insert_anon" on public.miembros_ocgc;
create policy "miembros_ocgc_insert_anon" on public.miembros_ocgc
    for insert to anon, authenticated with check (true);

drop policy if exists "miembros_ocgc_admin_all" on public.miembros_ocgc;
create policy "miembros_ocgc_admin_all" on public.miembros_ocgc
    for all to authenticated using (true) with check (true);

grant insert on public.miembros_ocgc to anon, authenticated;
grant all on public.miembros_ocgc to authenticated;

