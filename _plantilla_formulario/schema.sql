-- =============================================================================
-- Plantilla SQL para crear la tabla de un nuevo formulario en Supabase
-- =============================================================================
-- 1. Cambia 'nombre_de_la_tabla' por el nombre que desees (ej: 'inscripciones_taller_canto')
-- 2. Ejecuta este script en el SQL Editor de tu proyecto de Supabase (Dev y Prod)
-- =============================================================================

create table if not exists public.nombre_de_la_tabla (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    full_name text not null,
    email text not null,
    phone text not null,
    custom_option text not null,
    comments text,
    data_protection_accepted boolean not null default true
);

comment on table public.nombre_de_la_tabla is 
    'Respuestas del formulario: Nombre de la actividad OCGC';

create index if not exists nombre_de_la_tabla_created_at_idx 
    on public.nombre_de_la_tabla (created_at desc);

-- Políticas de Seguridad (RLS)
alter table public.nombre_de_la_tabla enable row level security;

-- Inserción pública (el formulario puede enviar respuestas sin autenticación previa)
drop policy if exists "anon inserta respuestas" on public.nombre_de_la_tabla;
create policy "anon inserta respuestas" 
    on public.nombre_de_la_tabla 
    for insert 
    to anon 
    with check (true);

drop policy if exists "auth inserta respuestas" on public.nombre_de_la_tabla;
create policy "auth inserta respuestas" 
    on public.nombre_de_la_tabla 
    for insert 
    to authenticated 
    with check (true);

-- Lectura solo para el equipo de administración autenticado
drop policy if exists "auth lee respuestas" on public.nombre_de_la_tabla;
create policy "auth lee respuestas" 
    on public.nombre_de_la_tabla 
    for select 
    to authenticated 
    using (true);

grant usage on schema public to anon, authenticated;
grant insert on public.nombre_de_la_tabla to anon, authenticated;
grant select on public.nombre_de_la_tabla to authenticated;
