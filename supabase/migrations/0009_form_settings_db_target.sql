-- =============================================================================
-- 0009 · Destino de base de datos configurable por formulario (cloud / local)
-- =============================================================================
-- Permite elegir desde admin.html si cada formulario guarda sus respuestas en
-- Supabase Cloud ('cloud') o en el servidor propio ('local').
-- =============================================================================

alter table public.form_settings
    add column if not exists db_target text not null default 'cloud';

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'form_settings_db_target_check'
          and conrelid = 'public.form_settings'::regclass
    ) then
        alter table public.form_settings
            add constraint form_settings_db_target_check
            check (db_target in ('cloud', 'local'));
    end if;
end $$;
