-- =============================================================================
-- SERVIDOR PROPIO · Cron cada minuto para envíos programados de exportaciones
-- =============================================================================
-- Aplicar en la instancia Supabase Self-Hosted (Docker) tras desplegar
-- `supabase/functions/send-scheduled-exports/`.
--
-- Sustituye `REEMPLAZAR_CON_WEBHOOK_SECRET` por el valor de `WEBHOOK_SECRET`
-- configurado en `supabase/docker/.env`.
-- =============================================================================

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
    perform cron.unschedule('ocgc_send_scheduled_exports');
exception when others then
    null;
end $$;

select cron.schedule(
    'ocgc_send_scheduled_exports',
    '* * * * *',
    $$
    select net.http_post(
        url := 'http://kong:8000/functions/v1/send-scheduled-exports',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-webhook-secret', 'REEMPLAZAR_CON_WEBHOOK_SECRET'
        ),
        body := '{}'::jsonb
    );
    $$
);
