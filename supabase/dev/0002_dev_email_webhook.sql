-- =============================================================================
-- SOLO DESARROLLO LOCAL · Triggers de notificación por correo (Mailpit)
-- =============================================================================
-- En producción estos webhooks se configuran desde Supabase Dashboard →
-- Database → Webhooks apuntando a la Edge Function desplegada con su secreto.
-- En local, pg_net llama al gateway interno de Docker (`kong:8000`) cada vez
-- que se inserta una fila en las tablas con trigger de correo.
-- Cada formulario nuevo que envíe correo necesita aquí su propio trigger
-- (ver docs/guia-crear-formulario-modular.md, sección 5).
-- =============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.dev_notify_confirmation_email()
returns trigger
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
    perform net.http_post(
        url := 'http://kong:8000/functions/v1/send-confirmation-email',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-webhook-secret', 'local-dev-webhook-secret'
        ),
        body := jsonb_build_object(
            'type', TG_OP,
            'table', TG_TABLE_NAME,
            'schema', TG_TABLE_SCHEMA,
            'record', to_jsonb(NEW)
        )
    );
    return NEW;
end;
$$;

drop trigger if exists trg_dev_email_tenores_bajos on public.respuestas_tenores_bajos;
create trigger trg_dev_email_tenores_bajos
    after insert on public.respuestas_tenores_bajos
    for each row
    execute function public.dev_notify_confirmation_email();

drop trigger if exists trg_dev_email_coro_infantil on public.inscripciones_coro_infantil;
create trigger trg_dev_email_coro_infantil
    after insert on public.inscripciones_coro_infantil
    for each row
    execute function public.dev_notify_confirmation_email();

drop trigger if exists trg_dev_email_registro_coro_infantil on public.respuestas_registro_coro_infantil;
create trigger trg_dev_email_registro_coro_infantil
    after insert on public.respuestas_registro_coro_infantil
    for each row
    execute function public.dev_notify_confirmation_email();

drop trigger if exists trg_dev_email_pruebas_coro on public.pruebas_coro;
create trigger trg_dev_email_pruebas_coro
    after insert on public.pruebas_coro
    for each row
    execute function public.dev_notify_confirmation_email();
