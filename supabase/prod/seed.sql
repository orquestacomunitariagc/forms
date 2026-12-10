-- =============================================================================
-- Seed de PRODUCCIÓN (idempotente y no destructivo)
-- =============================================================================
-- Crea la configuración inicial de los formularios, todos CERRADOS, para que se
-- abran desde el panel cuando el equipo lo decida.
--
-- Se aplica con:  npm run db:apply:prod
--
-- `on conflict do nothing` respeta cualquier cambio hecho desde admin.html.
-- No crea invitaciones, tokens ni usuarios de prueba.
-- =============================================================================

insert into public.form_settings (slug, title, description, published, access_type, closed_message)
values
    (
        'asistencia',
        'Ficha de participación',
        'Disponibilidad y compromiso de asistencia para el programa activo de la OCGC.',
        false,
        'group',
        'El plazo de la ficha de participación ha finalizado.'
    ),
    (
        'ensayos_tarde',
        'Ensayos de tarde',
        'Encuesta de disponibilidad para la jornada de ensayo doble de la orquesta.',
        false,
        'group',
        'El plazo de la encuesta de ensayos de tarde ha finalizado.'
    ),
    (
        'coro_infantil',
        'Coro Infantil OCGC',
        'Inscripción y reserva de franja para las pruebas de acceso del Coro Infantil.',
        false,
        'public',
        'El plazo de inscripción del Coro Infantil ha finalizado.'
    ),
    (
        'registro',
        'Registro de Miembro',
        'Ficha de alta censal para nuevos integrantes de la Orquesta y Coro (invitación nominal).',
        false,
        'invite',
        'El plazo de alta de miembros está cerrado.'
    )
on conflict (slug) do nothing;

-- `tenores_bajos` la crea la migración 0006, también cerrada.

-- -----------------------------------------------------------------------------
-- Administración
-- -----------------------------------------------------------------------------
-- 1. Crea el usuario en Supabase → Authentication → Users (o invítalo por correo).
-- 2. Ejecuta:  npm run admin:set -- correo@dominio.com --prod
-- -----------------------------------------------------------------------------
