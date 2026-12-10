-- =============================================================================
-- Seed de desarrollo (idempotente)
-- =============================================================================
-- Se puede aplicar varias veces. No sobrescribe decisiones de administración
-- salvo el estado de la invitación de prueba.

insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values
    ('asistencia', 'Ficha de participación', 'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC.', true, 'group', 'El plazo de la ficha de participación ha finalizado.'),
    ('ensayos_tarde', 'Ensayos de tarde', 'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.', true, 'group', 'El plazo de la encuesta de ensayos de tarde ha finalizado.'),
    ('coro_infantil', 'Coro Infantil OCGC', 'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.', true, 'public', 'El plazo de inscripción del Coro Infantil ha finalizado.'),
    ('registro', 'Registro de Miembro', 'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro (invitación nominal).', true, 'invite', 'El plazo de alta de miembros está cerrado.'),
    ('tenores_bajos', 'Convocatoria Tenores y Bajos', 'Ficha de participación para tenores y bajos: datos de contacto, tipo de voz y disponibilidad de ensayos.', false, 'public', 'El plazo de esta convocatoria está cerrado. Contacta con la OCGC si necesitas más información.')
on conflict (slug) do nothing;

-- El registro ya no usa tokens de formulario: se controla con invitaciones.
update public.form_settings
set access_type = 'invite', updated_at = now()
where slug = 'registro'
  and access_type <> 'invite';

-- Los formularios de la OCGC se abren con el enlace de grupo (WhatsApp).
update public.form_settings
set access_type = 'group', updated_at = now()
where slug in ('asistencia', 'ensayos_tarde')
  and access_type <> 'group';

-- Tokens de grupo para probar los formularios públicos en local.
insert into public.form_tokens (form_slug, token, token_type, recipient_name, description, is_active)
values
    ('asistencia', 'OCGC-GRUPO-ASISTENCIA-2026', 'group', 'Grupo OCGC', 'Token de grupo local', true),
    ('ensayos_tarde', 'OCGC-GRUPO-ENSAYOS-2026', 'group', 'Grupo OCGC', 'Token de grupo local', true)
on conflict (token) do nothing;

-- Invitación de prueba para el alta de miembros. Se reinicia a propósito.
insert into public.invitaciones_registro (
    codigo, nombre, apellidos, notas, expira_en
) values (
    'OCGC-TEST-0001', 'Invitación', 'de prueba', 'Invitación local para probar el registro',
    now() + interval '365 days'
)
on conflict (codigo) do update
set nombre = excluded.nombre,
    apellidos = excluded.apellidos,
    notas = excluded.notas,
    expira_en = excluded.expira_en,
    usada_en = null,
    usada_por = null,
    revocada_en = null;

-- Usuario administrador de desarrollo ya existente en el proyecto DEV.
insert into public.admin_users (user_id, role)
select u.id, 'admin'
from auth.users u
where u.email = 'ingreso_y_datos@orquestacomunitariagc.es'
on conflict (user_id) do update set role = 'admin';
