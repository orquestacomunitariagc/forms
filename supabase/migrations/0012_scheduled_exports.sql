-- =============================================================================
-- 0012 · Envíos programados de exportaciones por correo
-- =============================================================================

create table if not exists public.scheduled_exports (
    id uuid primary key default gen_random_uuid(),
    form_slug text not null,
    table_name text not null,
    form_title text,
    send_at timestamptz not null,
    formats text[] not null,
    to_emails text[] not null,
    cc_emails text[] not null default '{}'::text[],
    subject text,
    status text not null default 'pending',
    last_error text,
    sent_at timestamptz,
    row_count integer,
    created_by uuid references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    constraint scheduled_exports_formats_check
        check (cardinality(formats) > 0 and formats <@ array['pdf', 'xlsx', 'csv']::text[]),
    constraint scheduled_exports_to_emails_check
        check (cardinality(to_emails) > 0),
    constraint scheduled_exports_status_check
        check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled'))
);

create index if not exists idx_scheduled_exports_pending_send_at
    on public.scheduled_exports (status, send_at);

create index if not exists idx_scheduled_exports_form_slug
    on public.scheduled_exports (form_slug);

alter table public.scheduled_exports enable row level security;

drop policy if exists "scheduled_exports_admin_all" on public.scheduled_exports;
create policy "scheduled_exports_admin_all"
    on public.scheduled_exports
    for all
    to authenticated
    using (public.es_admin())
    with check (public.es_admin());

create or replace function public.reclamar_exportaciones_pendientes(p_id uuid default null)
returns setof public.scheduled_exports
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if p_id is not null then
        return query
        update public.scheduled_exports
        set status = 'processing',
            last_error = null,
            updated_at = now()
        where id = p_id
          and status <> 'processing'
        returning *;
        return;
    end if;

    return query
    with claimed as (
        select id
        from public.scheduled_exports
        where status = 'pending'
          and send_at <= now()
        order by send_at asc
        for update skip locked
    )
    update public.scheduled_exports se
    set status = 'processing',
        last_error = null,
        updated_at = now()
    from claimed
    where se.id = claimed.id
    returning se.*;
end;
$$;

revoke all on function public.reclamar_exportaciones_pendientes(uuid) from public, anon, authenticated;
grant execute on function public.reclamar_exportaciones_pendientes(uuid) to service_role;
