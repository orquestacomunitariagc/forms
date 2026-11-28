-- =============================================================================
-- SOLO DESARROLLO LOCAL · Alta con correo autoconfirmado
-- =============================================================================
-- En el proyecto DEV la confirmación de correo está activada y el envío de
-- emails tiene un límite muy bajo. Para poder probar el alta sin SMTP, esta
-- función crea el usuario de Supabase Auth ya confirmado.
--
-- NO aplicar este archivo en producción. En producción el flujo es:
--   auth.signUp() -> confirmación por correo -> registrar_miembro()
-- =============================================================================

create or replace function public.dev_registrar_miembro(
    p_codigo text,
    p_datos jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_uid uuid := gen_random_uuid();
    v_email text := lower(trim(coalesce(p_datos->>'email', '')));
    v_password text := coalesce(p_datos->>'password', '');
    v_username text := lower(trim(coalesce(p_datos->>'username', '')));
    v_miembro_id uuid;
begin
    if v_email = '' then
        raise exception 'Falta el correo electrónico.' using errcode = '22023';
    end if;

    if length(v_password) < 8
       or v_password !~ '[A-Za-z]'
       or v_password !~ '[0-9]' then
        raise exception 'La contraseña debe tener al menos 8 caracteres, una letra y un número.' using errcode = '22023';
    end if;

    if v_username = '' then
        raise exception 'Falta el nombre de usuario.' using errcode = '22023';
    end if;

    if exists (select 1 from auth.users u where lower(u.email) = v_email) then
        raise exception 'Ya existe una cuenta con este correo electrónico.' using errcode = '23505';
    end if;

    insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, created_at, updated_at,
        raw_app_meta_data, raw_user_meta_data,
        confirmation_token, recovery_token,
        email_change_token_new, email_change
    ) values (
        '00000000-0000-0000-0000-000000000000',
        v_uid, 'authenticated', 'authenticated', v_email,
        crypt(v_password, gen_salt('bf')),
        now(), now(), now(),
        jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
        jsonb_build_object('email_verified', true),
        '', '', '', ''
    );

    insert into auth.identities (
        id, provider_id, user_id, identity_data, provider,
        last_sign_in_at, created_at, updated_at
    ) values (
        gen_random_uuid(), v_uid::text, v_uid,
        jsonb_build_object(
            'sub', v_uid::text,
            'email', v_email,
            'email_verified', true
        ),
        'email', now(), now(), now()
    );

    v_miembro_id := public._registrar_miembro(p_codigo, p_datos, v_uid);

    return v_miembro_id;
end;
$$;

revoke all on function public.dev_registrar_miembro(text, jsonb) from public;
grant execute on function public.dev_registrar_miembro(text, jsonb) to anon, authenticated;
