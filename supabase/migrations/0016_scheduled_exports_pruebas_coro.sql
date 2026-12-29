-- =============================================================================
-- 0016 · Permitir exportaciones programadas de pruebas_coro
-- =============================================================================
-- La restricción de seguridad limita table_name a tablas de formularios
-- conocidas. pruebas_coro no sigue el prefijo respuestas_/inscripciones_, así
-- que debe añadirse explícitamente.
-- =============================================================================

alter table public.scheduled_exports
    drop constraint if exists scheduled_exports_table_name_check;

alter table public.scheduled_exports
    add constraint scheduled_exports_table_name_check check (
        table_name = any (array['v_miembros_completo', 'miembros', 'pruebas_coro']::text[])
        or table_name ~ '^(respuestas|inscripciones)_[a-z0-9_]+$'
    );
