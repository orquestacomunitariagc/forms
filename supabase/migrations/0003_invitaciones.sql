-- =============================================================================
-- 0003 · Invitaciones nominativas para el alta de miembros
-- =============================================================================

create or replace function public.generar_codigo_invitacion()
returns text
language sql
volatile
as $$
    select 'OCGC-' ||
           upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 4)) || '-' ||
           upper(substr(encode(gen_random_bytes(6), 'hex'), 7, 4));
$$;

create or replace function public.normalizar_codigo_invitacion()
returns trigger
language plpgsql
as $$
begin
    new.codigo := upper(trim(coalesce(new.codigo, '')));
    if new.codigo = '' then
        new.codigo := public.generar_codigo_invitacion();
    end if;
    return new;
end;
$$;

create table if not exists public.invitaciones_registro (
    id uuid primary key default gen_random_uuid(),
    codigo text not null unique,
    nombre text,
    apellidos text,
    email text,
    telefono text,
    fecha_nacimiento date,
    isla text,
    municipio text,
    agrupacion_id uuid references public.catalogo_agrupaciones(id),
    seccion_id uuid references public.catalogo_secciones(id),
    agrupacion2_id uuid references public.catalogo_agrupaciones(id),
    seccion2_id uuid references public.catalogo_secciones(id),
    agrupacion3_id uuid references public.catalogo_agrupaciones(id),
    seccion3_id uuid references public.catalogo_secciones(id),
    tiene_certificado boolean not null default false,
    notas text,
    expira_en timestamptz not null default (now() + interval '30 days'),
    usada_en timestamptz,
    usada_por uuid references auth.users(id) on delete set null,
    revocada_en timestamptz,
    creada_por uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now()
);

drop trigger if exists trg_normalizar_codigo_invitacion on public.invitaciones_registro;
create trigger trg_normalizar_codigo_invitacion
    before insert or update of codigo on public.invitaciones_registro
    for each row execute function public.normalizar_codigo_invitacion();

create index if not exists idx_invitaciones_registro_estado
    on public.invitaciones_registro (expira_en, usada_en, revocada_en);
create index if not exists idx_invitaciones_registro_created
    on public.invitaciones_registro (created_at desc);
