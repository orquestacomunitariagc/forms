-- =============================================================================
-- 0001 · Base del portal OCGC
-- =============================================================================
-- Tablas que ya existían en el proyecto. Se crean de forma idempotente para que
-- una base nueva pueda reconstruirse desde cero.
-- =============================================================================

create extension if not exists pgcrypto;
create extension if not exists citext;

-- -----------------------------------------------------------------------------
-- Configuración de formularios
-- -----------------------------------------------------------------------------
create table if not exists public.form_settings (
    slug text primary key,
    title text not null,
    description text,
    published boolean not null default true,
    closed_message text default 'Este formulario se encuentra cerrado actualmente.',
    access_type text not null default 'public',
    updated_at timestamptz not null default now()
);

alter table public.form_settings
    add column if not exists access_type text not null default 'public';

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'form_settings_access_type_check'
          and conrelid = 'public.form_settings'::regclass
    ) then
        alter table public.form_settings
            add constraint form_settings_access_type_check
            check (access_type in ('public', 'group', 'token', 'invite'));
    end if;
end $$;

-- -----------------------------------------------------------------------------
-- Tokens de acceso a formularios
-- -----------------------------------------------------------------------------
create table if not exists public.form_tokens (
    id uuid primary key default gen_random_uuid(),
    form_slug text not null,
    token text unique not null,
    token_type text not null default 'group',
    recipient_name text,
    description text,
    is_active boolean not null default true,
    is_used boolean not null default false,
    usage_count integer not null default 0,
    created_at timestamptz not null default now(),
    last_used_at timestamptz
);

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'form_tokens_token_type_check'
          and conrelid = 'public.form_tokens'::regclass
    ) then
        alter table public.form_tokens
            add constraint form_tokens_token_type_check
            check (token_type in ('group', 'nominal'));
    end if;
end $$;

create index if not exists idx_form_tokens_lookup on public.form_tokens (token, form_slug);
create index if not exists idx_form_tokens_slug on public.form_tokens (form_slug);

-- -----------------------------------------------------------------------------
-- Respuestas de los formularios existentes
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

create table if not exists public.respuestas_ensayos_tarde (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    instrument text not null,
    available_dates text not null
);

create table if not exists public.inscripciones_coro_infantil (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    guardian_name text not null,
    guardian_relationship text not null,
    guardian_phone text not null,
    guardian_email text not null,
    emergency_phone text,
    guardian2_name text,
    guardian2_relationship text,
    guardian2_phone text,
    guardian2_email text,
    child_name text not null,
    birth_date date not null,
    child_age int not null check (child_age between 1 and 18),
    choir_experience boolean not null,
    musical_background text not null,
    medical_notes text,
    audition_slot text not null,
    rehearsal_availability text not null,
    authorization_accepted boolean not null,
    data_protection_accepted boolean not null
);

create index if not exists respuestas_asistencia_created_at_idx
    on public.respuestas_asistencia (created_at desc);
create index if not exists respuestas_ensayos_tarde_created_at_idx
    on public.respuestas_ensayos_tarde (created_at desc);
create index if not exists inscripciones_coro_infantil_created_at_idx
    on public.inscripciones_coro_infantil (created_at desc);

-- Tabla antigua del censo. Se conserva por compatibilidad; el censo nuevo vive
-- en public.miembros.
create table if not exists public.miembros_ocgc (
    id uuid primary key default gen_random_uuid(),
    full_name text not null,
    dni text,
    email text,
    phone text,
    agrupacion text not null,
    instrumento_cuerda text not null,
    birth_date date,
    address text,
    city text,
    postal_code text,
    notes text,
    registered_via_token text,
    created_at timestamptz not null default now()
);
