-- =============================================================================
-- 0011 · Programación de apertura y cierre de formularios (timestamptz)
-- =============================================================================

alter table public.form_settings
    add column if not exists open_at timestamptz,
    add column if not exists close_at timestamptz;

do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'form_settings_schedule_check'
          and conrelid = 'public.form_settings'::regclass
    ) then
        alter table public.form_settings
            add constraint form_settings_schedule_check
            check (open_at is null or close_at is null or close_at > open_at);
    end if;
end $$;

create or replace function public.sincronizar_horarios_formularios()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    -- Cerrar formularios cuya hora de cierre ya llegó después de su última actualización
    update public.form_settings
    set published = false,
        updated_at = now()
    where close_at is not null
      and now() >= close_at
      and updated_at < close_at
      and published is distinct from false;

    -- Abrir formularios cuya hora de apertura ya llegó (y aún no han llegado al cierre)
    update public.form_settings
    set published = true,
        updated_at = now()
    where open_at is not null
      and now() >= open_at
      and (close_at is null or now() < close_at)
      and updated_at < open_at
      and published is distinct from true;
end;
$$;

grant execute on function public.sincronizar_horarios_formularios() to anon, authenticated;

do $$
begin
    if exists (select 1 from pg_extension where extname = 'pg_cron') then
        begin
            perform cron.unschedule('ocgc_sync_form_schedules');
        exception when others then
            null;
        end;
        begin
            perform cron.schedule(
                'ocgc_sync_form_schedules',
                '* * * * *',
                'select public.sincronizar_horarios_formularios();'
            );
        exception when others then
            null;
        end;
    end if;
end $$;

create or replace function public.validar_token_formulario(p_slug text, p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    v_settings public.form_settings;
    v_token public.form_tokens;
    v_effectively_published boolean;
begin
    select * into v_settings
    from public.form_settings
    where slug = p_slug;

    if not found then
        return jsonb_build_object('valid', false, 'reason', 'not_found');
    end if;

    if v_settings.open_at is not null and now() < v_settings.open_at then
        return jsonb_build_object('valid', false, 'reason', 'not_opened_yet');
    end if;

    if v_settings.close_at is not null
       and now() >= v_settings.close_at
       and (not v_settings.published or v_settings.updated_at < v_settings.close_at) then
        return jsonb_build_object('valid', false, 'reason', 'closed');
    end if;

    v_effectively_published := v_settings.published
        or (
            v_settings.open_at is not null
            and now() >= v_settings.open_at
            and v_settings.updated_at < v_settings.open_at
            and (v_settings.close_at is null or now() < v_settings.close_at)
        );

    if not v_effectively_published then
        return jsonb_build_object('valid', false, 'reason', 'closed');
    end if;

    select * into v_token
    from public.form_tokens
    where form_slug = p_slug
      and token = trim(coalesce(p_token, ''));

    if not found then
        return jsonb_build_object('valid', false, 'reason', 'not_found');
    end if;
    if not v_token.is_active then
        return jsonb_build_object('valid', false, 'reason', 'inactive');
    end if;
    if v_token.token_type = 'nominal' and v_token.is_used then
        return jsonb_build_object('valid', false, 'reason', 'already_used');
    end if;
    if v_settings.access_type = 'token' and v_token.token_type <> 'nominal' then
        return jsonb_build_object('valid', false, 'reason', 'wrong_type');
    end if;
    if v_settings.access_type = 'group' and v_token.token_type <> 'group' then
        return jsonb_build_object('valid', false, 'reason', 'wrong_type');
    end if;

    return jsonb_build_object(
        'valid', true,
        'data', jsonb_build_object(
            'id', v_token.id,
            'token_type', v_token.token_type,
            'recipient_name', v_token.recipient_name,
            'access_type', v_settings.access_type
        )
    );
end;
$$;
