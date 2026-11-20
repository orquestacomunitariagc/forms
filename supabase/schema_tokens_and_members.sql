-- =============================================================================
-- Migración: Sistema de Tokens (Grupo y Nominal) y Censo de Miembros OCGC
-- =============================================================================
-- Ejecuta este script en el SQL Editor de tu proyecto Supabase (Dev y Prod).
-- =============================================================================

-- 1. Ampliar form_settings con access_type
alter table public.form_settings
add column if not exists access_type text not null default 'public';

-- Registrar el formulario de registro/alta en form_settings
insert into public.form_settings (slug, title, description, published, closed_message, access_type)
values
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
    access_type = excluded.access_type;


-- -----------------------------------------------------------------------------
-- 2. TABLA: form_tokens (Unificada: enlaces de grupo multi-uso y nominales)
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

-- RLS para form_tokens
alter table public.form_tokens enable row level security;

-- Lectura: clientes anónimos y autenticados pueden verificar tokens
drop policy if exists "form_tokens_select_all" on public.form_tokens;
create policy "form_tokens_select_all" on public.form_tokens
    for select to anon, authenticated using (true);

-- Actualización de uso: clientes anónimos pueden registrar el uso de su token
drop policy if exists "form_tokens_update_usage" on public.form_tokens;
create policy "form_tokens_update_usage" on public.form_tokens
    for update to anon, authenticated
    using (true)
    with check (true);

-- Administración completa para usuarios autenticados
drop policy if exists "form_tokens_admin_all" on public.form_tokens;
create policy "form_tokens_admin_all" on public.form_tokens
    for all to authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated;
grant select, update on public.form_tokens to anon, authenticated;
grant all on public.form_tokens to authenticated;


-- -----------------------------------------------------------------------------
-- 3. TABLA: miembros_ocgc (Censo oficial / Respuestas del formulario de registro)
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

-- RLS para miembros_ocgc
alter table public.miembros_ocgc enable row level security;

-- Inserción anónima (al completar el formulario de registro)
drop policy if exists "miembros_ocgc_insert_anon" on public.miembros_ocgc;
create policy "miembros_ocgc_insert_anon" on public.miembros_ocgc
    for insert to anon, authenticated with check (true);

-- Administración completa para usuarios autenticados
drop policy if exists "miembros_ocgc_admin_all" on public.miembros_ocgc;
create policy "miembros_ocgc_admin_all" on public.miembros_ocgc
    for all to authenticated using (true) with check (true);

grant insert on public.miembros_ocgc to anon, authenticated;
grant all on public.miembros_ocgc to authenticated;
