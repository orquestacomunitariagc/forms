-- =============================================================================
-- 0002 · Catálogos de agrupaciones y secciones
-- =============================================================================

create table if not exists public.catalogo_agrupaciones (
    id uuid primary key default gen_random_uuid(),
    nombre text not null unique,
    slug text not null unique,
    activo boolean not null default true,
    visible_publico boolean not null default true,
    orden integer not null default 0,
    created_at timestamptz not null default now()
);

create table if not exists public.catalogo_secciones (
    id uuid primary key default gen_random_uuid(),
    agrupacion_id uuid not null references public.catalogo_agrupaciones(id) on delete cascade,
    nombre text not null,
    visible boolean not null default true,
    orden integer not null default 0,
    created_at timestamptz not null default now(),
    unique (agrupacion_id, nombre)
);

create index if not exists idx_catalogo_secciones_agrupacion
    on public.catalogo_secciones (agrupacion_id, orden);

insert into public.catalogo_agrupaciones (nombre, slug, activo, visible_publico, orden)
values
    ('Orquesta', 'orquesta', true, true, 1),
    ('Coro', 'coro', true, true, 2),
    ('Coro Infantil', 'coro_infantil', true, true, 3)
on conflict (slug) do update set
    nombre = excluded.nombre,
    activo = excluded.activo,
    visible_publico = excluded.visible_publico,
    orden = excluded.orden;

insert into public.catalogo_secciones (agrupacion_id, nombre, orden)
select a.id, s.nombre, s.orden
from public.catalogo_agrupaciones a
cross join (values
    ('Arpa', 1), ('Clarinete', 2), ('Contrabajo', 3), ('Fagot', 4),
    ('Flauta', 5), ('Oboe', 6), ('Órgano', 7), ('Percusión', 8),
    ('Piano', 9), ('Trombón', 10), ('Trompa', 11), ('Trompeta', 12),
    ('Tuba', 13), ('Viola', 14), ('Violín primero', 15),
    ('Violín segundo', 16), ('Violonchelo', 17), ('Guitarra', 18),
    ('Bajo', 19), ('Otro', 20)
) as s(nombre, orden)
where a.slug = 'orquesta'
on conflict (agrupacion_id, nombre) do nothing;

insert into public.catalogo_secciones (agrupacion_id, nombre, orden)
select a.id, s.nombre, s.orden
from public.catalogo_agrupaciones a
cross join (values
    ('Soprano', 1), ('Alto', 2), ('Tenor', 3), ('Bajo', 4), ('Otro', 5)
) as s(nombre, orden)
where a.slug = 'coro'
on conflict (agrupacion_id, nombre) do nothing;

insert into public.catalogo_secciones (agrupacion_id, nombre, orden)
select a.id, s.nombre, s.orden
from public.catalogo_agrupaciones a
cross join (values ('Coro Infantil', 1)) as s(nombre, orden)
where a.slug = 'coro_infantil'
on conflict (agrupacion_id, nombre) do nothing;
