-- =============================================================================
-- 0005 · Seguridad (RLS), RPC públicas y vistas
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------
create or replace function public.es_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select exists (
        select 1
        from public.admin_users au
        where au.user_id = auth.uid()
          and au.role in ('admin', 'coordinador')
    );
$$;

revoke all on function public.es_admin() from public;
grant execute on function public.es_admin() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Catálogos públicos
-- -----------------------------------------------------------------------------
create or replace function public.catalogos_publicos()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select jsonb_build_object(
        'agrupaciones',
        coalesce((
            select jsonb_agg(
                jsonb_build_object(
                    'id', a.id,
                    'nombre', a.nombre,
                    'slug', a.slug,
                    'secciones', coalesce((
                        select jsonb_agg(
                            jsonb_build_object('id', s.id, 'nombre', s.nombre)
                            order by s.orden, s.nombre
                        )
                        from public.catalogo_secciones s
                        where s.agrupacion_id = a.id
                          and s.visible
                    ), '[]'::jsonb)
                )
                order by a.orden, a.nombre
            )
            from public.catalogo_agrupaciones a
            where a.activo and a.visible_publico
        ), '[]'::jsonb)
    );
$$;

revoke all on function public.catalogos_publicos() from public;
grant execute on function public.catalogos_publicos() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Invitaciones
-- -----------------------------------------------------------------------------
create or replace function public.validar_invitacion(p_codigo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
    v_codigo text := upper(trim(coalesce(p_codigo, '')));
    v_inv public.invitaciones_registro;
    v_agrupaciones jsonb;
begin
    if v_codigo = '' then
        return jsonb_build_object('valida', false, 'motivo', 'codigo_vacio');
    end if;

    select * into v_inv
    from public.invitaciones_registro
    where codigo = v_codigo;

    if not found then
        return jsonb_build_object('valida', false, 'motivo', 'no_encontrada');
    end if;

    if v_inv.revocada_en is not null then
        return jsonb_build_object('valida', false, 'motivo', 'revocada');
    end if;

    if v_inv.usada_en is not null then
        return jsonb_build_object('valida', false, 'motivo', 'usada');
    end if;

    if v_inv.expira_en < now() then
        return jsonb_build_object('valida', false, 'motivo', 'expirada');
    end if;

    select coalesce(jsonb_agg(x.item order by x.orden), '[]'::jsonb)
    into v_agrupaciones
    from (
        select 1 as orden, jsonb_build_object(
            'agrupacion_id', a1.id, 'agrupacion_nombre', a1.nombre,
            'seccion_id', s1.id, 'seccion_nombre', s1.nombre
        ) as item
        from public.catalogo_agrupaciones a1
        join public.catalogo_secciones s1 on s1.id = v_inv.seccion_id
        where a1.id = v_inv.agrupacion_id

        union all

        select 2, jsonb_build_object(
            'agrupacion_id', a2.id, 'agrupacion_nombre', a2.nombre,
            'seccion_id', s2.id, 'seccion_nombre', s2.nombre
        )
        from public.catalogo_agrupaciones a2
        join public.catalogo_secciones s2 on s2.id = v_inv.seccion2_id
        where a2.id = v_inv.agrupacion2_id

        union all

        select 3, jsonb_build_object(
            'agrupacion_id', a3.id, 'agrupacion_nombre', a3.nombre,
            'seccion_id', s3.id, 'seccion_nombre', s3.nombre
        )
        from public.catalogo_agrupaciones a3
        join public.catalogo_secciones s3 on s3.id = v_inv.seccion3_id
        where a3.id = v_inv.agrupacion3_id
    ) x;

    return jsonb_build_object(
        'valida', true,
        'invitacion', jsonb_build_object(
            'id', v_inv.id,
            'codigo', v_inv.codigo,
            'nombre', v_inv.nombre,
            'apellidos', v_inv.apellidos,
            'email', v_inv.email,
            'telefono', v_inv.telefono,
            'fecha_nacimiento', v_inv.fecha_nacimiento,
            'isla', v_inv.isla,
            'municipio', v_inv.municipio,
            'tiene_certificado', v_inv.tiene_certificado,
            'agrupaciones', v_agrupaciones,
            'expira_en', v_inv.expira_en
        )
    );
end;
$$;

revoke all on function public.validar_invitacion(text) from public;
grant execute on function public.validar_invitacion(text) to anon, authenticated;

create or replace function public.username_disponible(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select not exists (
        select 1 from public.miembros m
        where m.username = lower(trim(coalesce(p_username, '')))::citext
    );
$$;

revoke all on function public.username_disponible(text) from public;
grant execute on function public.username_disponible(text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Alta de miembro. Uso interno: requiere auth.uid() y una invitación válida.
-- -----------------------------------------------------------------------------
create or replace function public._registrar_miembro(
    p_codigo text,
    p_datos jsonb,
    p_uid uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
    v_codigo text := upper(trim(coalesce(p_codigo, '')));
    v_inv public.invitaciones_registro;
    v_miembro_id uuid;
    v_existente uuid;
    v_email text := lower(trim(coalesce(p_datos->>'email', '')));
    v_username text := lower(trim(coalesce(p_datos->>'username', '')));
    v_dni text := upper(trim(coalesce(p_datos->>'dni', '')));
    v_agrupaciones jsonb := coalesce(p_datos->'agrupaciones', '[]'::jsonb);
    v_item jsonb;
    v_orden smallint := 0;
    v_agrupacion_id uuid;
    v_seccion_id uuid;
begin
    if p_uid is null then
        raise exception 'No hay una sesión autenticada.' using errcode = '42501';
    end if;

    if v_codigo = '' then
        raise exception 'Falta el código de invitación.' using errcode = '22023';
    end if;

    select * into v_inv
    from public.invitaciones_registro
    where codigo = v_codigo
    for update;

    if not found then
        raise exception 'La invitación no existe.' using errcode = '22023';
    end if;
    if v_inv.revocada_en is not null then
        raise exception 'La invitación ha sido revocada.' using errcode = '22023';
    end if;
    if v_inv.expira_en < now() then
        raise exception 'La invitación ha caducado.' using errcode = '22023';
    end if;
    if v_inv.usada_en is not null then
        select id into v_existente
        from public.miembros
        where auth_user_id = p_uid
          and registered_via_invite = v_inv.id;
        if v_existente is not null then
            return v_existente;
        end if;
        raise exception 'La invitación ya fue utilizada.' using errcode = '22023';
    end if;

    if v_inv.email is not null and v_inv.email <> ''
       and lower(v_inv.email) <> v_email then
        raise exception 'El correo no coincide con el de la invitación.' using errcode = '22023';
    end if;

    if coalesce(p_datos->>'first_name', '') = ''
       or coalesce(p_datos->>'surname', '') = ''
       or v_dni = ''
       or coalesce(p_datos->>'birth_date', '') = ''
       or coalesce(p_datos->>'phone', '') = ''
       or coalesce(p_datos->>'isla', '') = ''
       or coalesce(p_datos->>'municipio', '') = ''
       or v_email = ''
       or v_username = '' then
        raise exception 'Faltan datos obligatorios.' using errcode = '22023';
    end if;

    if p_datos->>'consent' is distinct from 'true' then
        raise exception 'Debes aceptar la política de protección de datos.' using errcode = '22023';
    end if;

    if jsonb_typeof(v_agrupaciones) <> 'array'
       or jsonb_array_length(v_agrupaciones) < 1
       or jsonb_array_length(v_agrupaciones) > 3 then
        raise exception 'Debes indicar entre 1 y 3 agrupaciones.' using errcode = '22023';
    end if;

    if exists (select 1 from public.miembros where auth_user_id = p_uid) then
        raise exception 'Este usuario ya tiene una ficha de miembro.' using errcode = '23505';
    end if;
    if exists (select 1 from public.miembros where username = v_username::citext) then
        raise exception 'El nombre de usuario ya está en uso.' using errcode = '23505';
    end if;
    if exists (select 1 from public.miembros where dni = v_dni) then
        raise exception 'El DNI/NIE ya está registrado.' using errcode = '23505';
    end if;
    if exists (select 1 from public.miembros where email = v_email::citext) then
        raise exception 'El correo ya está registrado.' using errcode = '23505';
    end if;

    insert into public.miembros (
        auth_user_id, username, first_name, surname, dni, birth_date,
        phone, email, isla, municipio, empadronamiento,
        has_certificate, certificate_type, trabajo, estudios,
        registered_via_invite
    ) values (
        p_uid, v_username::citext,
        trim(p_datos->>'first_name'), trim(p_datos->>'surname'), v_dni,
        (p_datos->>'birth_date')::date,
        trim(p_datos->>'phone'), v_email::citext,
        trim(p_datos->>'isla'), trim(p_datos->>'municipio'),
        nullif(trim(coalesce(p_datos->>'empadronamiento', '')), ''),
        coalesce((p_datos->>'has_certificate')::boolean, false),
        nullif(trim(coalesce(p_datos->>'certificate_type', '')), ''),
        nullif(trim(coalesce(p_datos->>'trabajo', '')), ''),
        nullif(trim(coalesce(p_datos->>'estudios', '')), ''),
        v_inv.id
    )
    returning id into v_miembro_id;

    for v_item in select * from jsonb_array_elements(v_agrupaciones)
    loop
        v_orden := v_orden + 1;
        v_agrupacion_id := nullif(v_item->>'agrupacion_id', '')::uuid;
        v_seccion_id := nullif(v_item->>'seccion_id', '')::uuid;

        if v_agrupacion_id is null or v_seccion_id is null then
            raise exception 'Agrupación o sección no válida.' using errcode = '22023';
        end if;

        if not exists (
            select 1 from public.catalogo_secciones s
            where s.id = v_seccion_id and s.agrupacion_id = v_agrupacion_id
        ) then
            raise exception 'La sección no pertenece a la agrupación indicada.' using errcode = '22023';
        end if;

        insert into public.miembro_agrupaciones (
            miembro_id, agrupacion_id, seccion_id, orden
        ) values (
            v_miembro_id, v_agrupacion_id, v_seccion_id, v_orden
        );
    end loop;

    insert into public.consentimientos_miembro (
        miembro_id, tipo, version, aceptado, aceptado_en, texto_hash
    ) values (
        v_miembro_id, 'rgpd', '1.0', true, now(),
        encode(digest('rgpd-v1.0', 'sha256'), 'hex')
    );

    update public.invitaciones_registro
    set usada_en = now(), usada_por = p_uid
    where id = v_inv.id;

    return v_miembro_id;
end;
$$;

revoke all on function public._registrar_miembro(text, jsonb, uuid) from public;

create or replace function public.registrar_miembro(p_codigo text, p_datos jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if auth.uid() is null then
        raise exception 'Debes iniciar sesión para completar el alta.' using errcode = '42501';
    end if;
    return public._registrar_miembro(p_codigo, p_datos, auth.uid());
end;
$$;

revoke all on function public.registrar_miembro(text, jsonb) from public;
grant execute on function public.registrar_miembro(text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Tokens de formularios (sustituyen la lectura directa de form_tokens)
-- -----------------------------------------------------------------------------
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
begin
    select * into v_settings
    from public.form_settings
    where slug = p_slug;

    if not found then
        return jsonb_build_object('valid', false, 'reason', 'not_found');
    end if;

    if not v_settings.published then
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

revoke all on function public.validar_token_formulario(text, text) from public;
grant execute on function public.validar_token_formulario(text, text) to anon, authenticated;

create or replace function public.consumir_token_formulario(p_slug text, p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_token public.form_tokens;
begin
    update public.form_tokens
    set usage_count = usage_count + 1,
        last_used_at = now(),
        is_used = case when token_type = 'nominal' then true else is_used end
    where form_slug = p_slug
      and token = trim(coalesce(p_token, ''))
      and is_active
      and not (token_type = 'nominal' and is_used)
    returning * into v_token;

    if not found then
        return jsonb_build_object('consumed', false);
    end if;

    return jsonb_build_object(
        'consumed', true,
        'token_type', v_token.token_type,
        'usage_count', v_token.usage_count
    );
end;
$$;

revoke all on function public.consumir_token_formulario(text, text) from public;
grant execute on function public.consumir_token_formulario(text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Vistas
-- -----------------------------------------------------------------------------
create or replace view public.v_miembros_completo
with (security_invoker = true)
as
select
    m.id,
    m.auth_user_id,
    m.username::text as username,
    m.first_name,
    m.surname,
    m.first_name || ' ' || m.surname as full_name,
    m.dni,
    m.birth_date,
    m.phone,
    m.email::text as email,
    m.isla,
    m.municipio,
    m.empadronamiento,
    m.has_certificate,
    m.certificate_type,
    m.trabajo,
    m.estudios,
    m.status,
    m.registered_via_invite,
    i.codigo as invite_code,
    m.created_at,
    m.updated_at,
    ma1.agrupacion_nombre as agrupacion_1,
    ma1.seccion_nombre as seccion_1,
    ma2.agrupacion_nombre as agrupacion_2,
    ma2.seccion_nombre as seccion_2,
    ma3.agrupacion_nombre as agrupacion_3,
    ma3.seccion_nombre as seccion_3,
    coalesce(ma1.agrupacion_nombre, '') as agrupacion,
    coalesce(ma1.seccion_nombre, '') as instrumento_cuerda,
    m.municipio as city,
    c.aceptado as consentimiento_rgpd,
    c.aceptado_en as consentimiento_en,
    i.codigo as registered_via_token
from public.miembros m
left join public.invitaciones_registro i on i.id = m.registered_via_invite
left join lateral (
    select a.nombre as agrupacion_nombre, s.nombre as seccion_nombre
    from public.miembro_agrupaciones x
    join public.catalogo_agrupaciones a on a.id = x.agrupacion_id
    join public.catalogo_secciones s on s.id = x.seccion_id
    where x.miembro_id = m.id and x.orden = 1
) ma1 on true
left join lateral (
    select a.nombre as agrupacion_nombre, s.nombre as seccion_nombre
    from public.miembro_agrupaciones x
    join public.catalogo_agrupaciones a on a.id = x.agrupacion_id
    join public.catalogo_secciones s on s.id = x.seccion_id
    where x.miembro_id = m.id and x.orden = 2
) ma2 on true
left join lateral (
    select a.nombre as agrupacion_nombre, s.nombre as seccion_nombre
    from public.miembro_agrupaciones x
    join public.catalogo_agrupaciones a on a.id = x.agrupacion_id
    join public.catalogo_secciones s on s.id = x.seccion_id
    where x.miembro_id = m.id and x.orden = 3
) ma3 on true
left join public.consentimientos_miembro c
    on c.miembro_id = m.id and c.tipo = 'rgpd' and c.version = '1.0';

grant select on public.v_miembros_completo to authenticated;

create or replace view public.v_invitaciones_estado
with (security_invoker = true)
as
select
    i.*,
    case
        when i.revocada_en is not null then 'revocada'
        when i.usada_en is not null then 'usada'
        when i.expira_en < now() then 'expirada'
        else 'pendiente'
    end as estado
from public.invitaciones_registro i;

grant select on public.v_invitaciones_estado to authenticated;

-- -----------------------------------------------------------------------------
-- Grants de tablas nuevas
-- -----------------------------------------------------------------------------
grant select on public.catalogo_agrupaciones to anon, authenticated;
grant select on public.catalogo_secciones to anon, authenticated;
grant select on public.miembros to authenticated;
grant select on public.miembro_agrupaciones to authenticated;
grant select on public.consentimientos_miembro to authenticated;
grant select on public.admin_users to authenticated;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.catalogo_agrupaciones enable row level security;
alter table public.catalogo_secciones enable row level security;
alter table public.invitaciones_registro enable row level security;
alter table public.miembros enable row level security;
alter table public.miembro_agrupaciones enable row level security;
alter table public.consentimientos_miembro enable row level security;
alter table public.admin_users enable row level security;
alter table public.form_settings enable row level security;
alter table public.form_tokens enable row level security;
alter table public.miembros_ocgc enable row level security;
alter table public.respuestas_asistencia enable row level security;
alter table public.respuestas_ensayos_tarde enable row level security;
alter table public.inscripciones_coro_infantil enable row level security;

-- Catálogos
drop policy if exists catalogo_agrupaciones_public on public.catalogo_agrupaciones;
create policy catalogo_agrupaciones_public on public.catalogo_agrupaciones
    for select to anon, authenticated
    using (activo and visible_publico);

drop policy if exists catalogo_agrupaciones_admin on public.catalogo_agrupaciones;
create policy catalogo_agrupaciones_admin on public.catalogo_agrupaciones
    for all to authenticated
    using (public.es_admin())
    with check (public.es_admin());

drop policy if exists catalogo_secciones_public on public.catalogo_secciones;
create policy catalogo_secciones_public on public.catalogo_secciones
    for select to anon, authenticated
    using (visible);

drop policy if exists catalogo_secciones_admin on public.catalogo_secciones;
create policy catalogo_secciones_admin on public.catalogo_secciones
    for all to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Invitaciones: solo administración. El registro usa RPC security definer.
drop policy if exists invitaciones_admin on public.invitaciones_registro;
create policy invitaciones_admin on public.invitaciones_registro
    for all to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Miembros
drop policy if exists miembros_select_own on public.miembros;
create policy miembros_select_own on public.miembros
    for select to authenticated
    using (auth_user_id = auth.uid() or public.es_admin());

drop policy if exists miembros_admin_update on public.miembros;
create policy miembros_admin_update on public.miembros
    for update to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Agrupaciones del miembro
drop policy if exists miembro_agrupaciones_select on public.miembro_agrupaciones;
create policy miembro_agrupaciones_select on public.miembro_agrupaciones
    for select to authenticated
    using (
        public.es_admin()
        or exists (
            select 1 from public.miembros m
            where m.id = miembro_agrupaciones.miembro_id
              and m.auth_user_id = auth.uid()
        )
    );

-- Consentimientos
drop policy if exists consentimientos_select on public.consentimientos_miembro;
create policy consentimientos_select on public.consentimientos_miembro
    for select to authenticated
    using (
        public.es_admin()
        or exists (
            select 1 from public.miembros m
            where m.id = consentimientos_miembro.miembro_id
              and m.auth_user_id = auth.uid()
        )
    );

-- Administradores: cada usuario ve su propio rol; la administración ve todo.
drop policy if exists admin_users_select on public.admin_users;
create policy admin_users_select on public.admin_users
    for select to authenticated
    using (user_id = auth.uid() or public.es_admin());

-- Configuración de formularios
drop policy if exists form_settings_select_public on public.form_settings;
create policy form_settings_select_public on public.form_settings
    for select to anon, authenticated
    using (true);

drop policy if exists form_settings_insert_auth on public.form_settings;
drop policy if exists form_settings_update_auth on public.form_settings;
drop policy if exists form_settings_admin_insert on public.form_settings;
create policy form_settings_admin_insert on public.form_settings
    for insert to authenticated
    with check (public.es_admin());

drop policy if exists form_settings_admin_update on public.form_settings;
create policy form_settings_admin_update on public.form_settings
    for update to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Tokens: nunca accesibles a anon. Los formularios usan las RPC.
drop policy if exists form_tokens_select_all on public.form_tokens;
drop policy if exists form_tokens_update_usage on public.form_tokens;
drop policy if exists form_tokens_admin_all on public.form_tokens;
create policy form_tokens_admin_all on public.form_tokens
    for all to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Respuestas: envío público, lectura solo administración.
drop policy if exists "anon inserta asistencia" on public.respuestas_asistencia;
drop policy if exists "auth inserta asistencia" on public.respuestas_asistencia;
drop policy if exists "auth lee asistencia" on public.respuestas_asistencia;
drop policy if exists respuestas_asistencia_insert on public.respuestas_asistencia;
create policy respuestas_asistencia_insert on public.respuestas_asistencia
    for insert to anon, authenticated
    with check (true);
drop policy if exists respuestas_asistencia_admin_select on public.respuestas_asistencia;
create policy respuestas_asistencia_admin_select on public.respuestas_asistencia
    for select to authenticated
    using (public.es_admin());

drop policy if exists "anon inserta ensayos tarde" on public.respuestas_ensayos_tarde;
drop policy if exists "auth inserta ensayos tarde" on public.respuestas_ensayos_tarde;
drop policy if exists "auth lee ensayos tarde" on public.respuestas_ensayos_tarde;
drop policy if exists respuestas_ensayos_tarde_insert on public.respuestas_ensayos_tarde;
create policy respuestas_ensayos_tarde_insert on public.respuestas_ensayos_tarde
    for insert to anon, authenticated
    with check (true);
drop policy if exists respuestas_ensayos_tarde_admin_select on public.respuestas_ensayos_tarde;
create policy respuestas_ensayos_tarde_admin_select on public.respuestas_ensayos_tarde
    for select to authenticated
    using (public.es_admin());

drop policy if exists "anon inserta inscripciones" on public.inscripciones_coro_infantil;
drop policy if exists "auth inserta inscripciones" on public.inscripciones_coro_infantil;
drop policy if exists "auth lee inscripciones" on public.inscripciones_coro_infantil;
drop policy if exists inscripciones_coro_insert on public.inscripciones_coro_infantil;
create policy inscripciones_coro_insert on public.inscripciones_coro_infantil
    for insert to anon, authenticated
    with check (true);
drop policy if exists inscripciones_coro_admin_select on public.inscripciones_coro_infantil;
create policy inscripciones_coro_admin_select on public.inscripciones_coro_infantil
    for select to authenticated
    using (public.es_admin());

-- Censo antiguo: solo administración.
drop policy if exists miembros_ocgc_admin_all on public.miembros_ocgc;
drop policy if exists miembros_ocgc_insert_anon on public.miembros_ocgc;
create policy miembros_ocgc_admin_all on public.miembros_ocgc
    for all to authenticated
    using (public.es_admin())
    with check (public.es_admin());

-- Las invitaciones no deben bloquear el borrado de usuarios de Auth.
do $$
begin
    if exists (
        select 1 from pg_constraint
        where conname = 'invitaciones_registro_usada_por_fkey'
          and conrelid = 'public.invitaciones_registro'::regclass
    ) then
        alter table public.invitaciones_registro
            drop constraint invitaciones_registro_usada_por_fkey;
    end if;
    alter table public.invitaciones_registro
        add constraint invitaciones_registro_usada_por_fkey
        foreign key (usada_por) references auth.users(id) on delete set null;

    if exists (
        select 1 from pg_constraint
        where conname = 'invitaciones_registro_creada_por_fkey'
          and conrelid = 'public.invitaciones_registro'::regclass
    ) then
        alter table public.invitaciones_registro
            drop constraint invitaciones_registro_creada_por_fkey;
    end if;
    alter table public.invitaciones_registro
        add constraint invitaciones_registro_creada_por_fkey
        foreign key (creada_por) references auth.users(id) on delete set null;
end $$;

-- FK de tokens a la configuración de formularios
do $$
begin
    if not exists (
        select 1 from pg_constraint
        where conname = 'form_tokens_form_slug_fkey'
          and conrelid = 'public.form_tokens'::regclass
    ) then
        alter table public.form_tokens
            add constraint form_tokens_form_slug_fkey
            foreign key (form_slug) references public.form_settings(slug)
            on update cascade on delete cascade;
    end if;
end $$;

