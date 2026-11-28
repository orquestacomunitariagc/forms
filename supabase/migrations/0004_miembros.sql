-- =============================================================================
-- 0004 · Miembros, agrupaciones por miembro y consentimientos
-- =============================================================================

create extension if not exists citext;

create table if not exists public.miembros (
    id uuid primary key default gen_random_uuid(),
    auth_user_id uuid not null unique references auth.users(id) on delete cascade,
    username citext not null unique,
    first_name text not null,
    surname text not null,
    dni text not null unique,
    birth_date date not null,
    phone text not null,
    email citext not null unique,
    isla text not null,
    municipio text not null,
    empadronamiento text,
    has_certificate boolean not null default false,
    certificate_type text,
    trabajo text,
    estudios text,
    status text not null default 'pendiente'
        check (status in ('pendiente', 'activo', 'baja')),
    registered_via_invite uuid references public.invitaciones_registro(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.miembro_agrupaciones (
    id uuid primary key default gen_random_uuid(),
    miembro_id uuid not null references public.miembros(id) on delete cascade,
    agrupacion_id uuid not null references public.catalogo_agrupaciones(id),
    seccion_id uuid not null references public.catalogo_secciones(id),
    orden smallint not null check (orden between 1 and 3),
    created_at timestamptz not null default now(),
    unique (miembro_id, orden),
    unique (miembro_id, agrupacion_id, seccion_id)
);

create table if not exists public.consentimientos_miembro (
    id uuid primary key default gen_random_uuid(),
    miembro_id uuid not null references public.miembros(id) on delete cascade,
    tipo text not null default 'rgpd',
    version text not null default '1.0',
    aceptado boolean not null default false,
    aceptado_en timestamptz,
    texto_hash text,
    created_at timestamptz not null default now(),
    unique (miembro_id, tipo, version)
);

create table if not exists public.admin_users (
    user_id uuid primary key references auth.users(id) on delete cascade,
    role text not null default 'admin'
        check (role in ('admin', 'coordinador', 'consulta')),
    created_at timestamptz not null default now()
);

create index if not exists idx_miembros_status on public.miembros (status);
create index if not exists idx_miembros_isla on public.miembros (isla);
create index if not exists idx_miembro_agrupaciones_miembro
    on public.miembro_agrupaciones (miembro_id, orden);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

drop trigger if exists trg_miembros_updated_at on public.miembros;
create trigger trg_miembros_updated_at
    before update on public.miembros
    for each row execute function public.touch_updated_at();
