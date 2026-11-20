-- =============================================================================
-- Esquema y configuración para la gestión centralizada de formularios OCGC
-- =============================================================================
-- Este script crea la tabla `form_settings` en Supabase para almacenar el estado
-- de publicación (activo / inactivo) y mensajes de cierre de cada formulario.
--
-- Ejecutar en el SQL Editor del proyecto Supabase: https://supabase.com/dashboard
-- =============================================================================

create table if not exists public.form_settings (
    slug text primary key,
    title text not null,
    description text,
    published boolean not null default true,
    closed_message text default 'Este formulario se encuentra cerrado actualmente.',
    updated_at timestamptz not null default now()
);

comment on table public.form_settings is 
    'Estado y configuración de publicación en vivo para cada formulario del portal OCGC.';

-- Semilla inicial con los formularios del ecosistema
insert into public.form_settings (slug, title, description, published, closed_message)
values
    (
        'asistencia',
        'Ficha de participación',
        'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC (Orquesta y Coro).',
        true,
        'El plazo para completar la ficha de participación de este programa ha finalizado.'
    ),
    (
        'ensayos_tarde',
        'Ensayos de tarde',
        'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        true,
        'La encuesta sobre los ensayos de tarde ya ha concluido.'
    ),
    (
        'coro_infantil',
        'Inscripción Coro Infantil OCGC',
        'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        true,
        'El periodo de inscripción para las pruebas del Coro Infantil está cerrado.'
    )
on conflict (slug) do update set
    title = excluded.title,
    description = excluded.description;

-- Habilitar Row Level Security (RLS)
alter table public.form_settings enable row level security;

-- Política 1: Lectura pública (anon y authenticated)
-- Permite que la portada y el gatekeeper lean el estado de publicación sin autenticación.
drop policy if exists "form_settings_select_public" on public.form_settings;
create policy "form_settings_select_public"
    on public.form_settings
    for select
    to anon, authenticated
    using (true);

-- Política 2: Inserción solo administradores autenticados
drop policy if exists "form_settings_insert_auth" on public.form_settings;
create policy "form_settings_insert_auth"
    on public.form_settings
    for insert
    to authenticated
    with check (true);

-- Política 3: Actualización solo administradores autenticados
drop policy if exists "form_settings_update_auth" on public.form_settings;
create policy "form_settings_update_auth"
    on public.form_settings
    for update
    to authenticated
    using (true)
    with check (true);

-- Otorgar permisos al esquema public
grant usage on schema public to anon, authenticated;
grant select on public.form_settings to anon, authenticated;
grant insert, update on public.form_settings to authenticated;
