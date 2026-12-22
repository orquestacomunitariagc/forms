-- =============================================================================
-- 0014 · Centro de enseñanza musical en respuestas_registro_coro_infantil
-- =============================================================================

alter table public.respuestas_registro_coro_infantil
    add column if not exists music_school_student boolean not null default false,
    add column if not exists music_schools text;
