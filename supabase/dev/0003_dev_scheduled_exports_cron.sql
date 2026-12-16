-- =============================================================================
-- DESARROLLO LOCAL · Cron cada minuto para envíos programados de exportaciones
-- =============================================================================
-- Uso con `supabase start` + `npm run functions:serve`.
-- Sustituye `REEMPLAZAR_CON_WEBHOOK_SECRET` por el valor de `WEBHOOK_SECRET`
-- de `supabase/.env`.
-- =============================================================================

create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
    perform cron.unschedule('ocgc_dev_send_scheduled_exports');
exception when others then
    null;
end $$;

select cron.schedule(
    'ocgc_dev_send_scheduled_exports',
    '* * * * *',
    $$
    select net.http_post(
        url := 'http://host.docker.internal:54321/functions/v1/send-scheduled-exports',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-webhook-secret', 'REEMPLAZAR_CON_WEBHOOK_SECRET'
        ),
        body := '{}'::jsonb
    );
    $$
);
