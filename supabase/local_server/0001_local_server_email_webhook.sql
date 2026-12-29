-- =============================================================================
-- SERVIDOR PROPIO DE MENORES · Triggers de notificación por correo
-- =============================================================================
-- Aplicar en la instancia Supabase Self-Hosted (Docker) del servidor de
-- menores tras desplegar `supabase/functions/send-confirmation-email/`.
--
-- Antes de ejecutarlo, sustituye `REEMPLAZAR_CON_WEBHOOK_SECRET` por el mismo
-- valor de `WEBHOOK_SECRET` configurado en tu servidor Docker.
-- =============================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.minors_notify_confirmation_email()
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
            'x-webhook-secret', 'REEMPLAZAR_CON_WEBHOOK_SECRET'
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

drop trigger if exists trg_minors_email_coro_infantil on public.inscripciones_coro_infantil;
create trigger trg_minors_email_coro_infantil
    after insert on public.inscripciones_coro_infantil
    for each row
    execute function public.minors_notify_confirmation_email();

drop trigger if exists trg_minors_email_registro_coro_infantil on public.respuestas_registro_coro_infantil;
create trigger trg_minors_email_registro_coro_infantil
    after insert on public.respuestas_registro_coro_infantil
    for each row
    execute function public.minors_notify_confirmation_email();

drop trigger if exists trg_minors_email_pruebas_coro on public.pruebas_coro;
create trigger trg_minors_email_pruebas_coro
    after insert on public.pruebas_coro
    for each row
    execute function public.minors_notify_confirmation_email();
