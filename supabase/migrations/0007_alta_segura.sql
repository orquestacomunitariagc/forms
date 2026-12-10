-- =============================================================================
-- 0007 · Endurecer el alta de miembros en producción
-- =============================================================================
-- `registrar_miembro` crea la ficha usando la sesión de Auth. Antes no
-- comprobaba que el correo de la sesión coincidiera con el del formulario, así
-- que una cuenta autenticada podía registrar una ficha con otro correo.
--
-- Esta versión exige que ambos coincidan. Idempotente.
-- =============================================================================

create or replace function public.registrar_miembro(p_codigo text, p_datos jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_session_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
    v_payload_email text := lower(trim(coalesce(p_datos ->> 'email', '')));
begin
    if auth.uid() is null then
        raise exception 'Debes iniciar sesión para completar el alta.' using errcode = '42501';
    end if;

    if v_session_email = '' or v_session_email <> v_payload_email then
        raise exception 'El correo de la sesión no coincide con el del alta.' using errcode = '22023';
    end if;

    return public._registrar_miembro(p_codigo, p_datos, auth.uid());
end;
$$;

revoke all on function public.registrar_miembro(text, jsonb) from public;
grant execute on function public.registrar_miembro(text, jsonb) to authenticated;
