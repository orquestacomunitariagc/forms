# Base de datos (Supabase DEV)

Modelo reproducible para el portal de participación y el alta de miembros.
Todo se aplica con `npm run db:apply:dev` (migraciones + seed + utilidades DEV)
o con `npm run db:apply:prod` (migraciones + `supabase/prod/seed.sql`, con los
formularios cerrados y sin datos de prueba).

## Migraciones

| Archivo | Contenido |
|---|---|
| `0001_baseline_portal.sql` | `form_settings`, `form_tokens`, respuestas de formularios, `inscripciones_coro_infantil` y el censo antiguo `miembros_ocgc` |
| `0002_catalogos.sql` | `catalogo_agrupaciones` y `catalogo_secciones` |
| `0003_invitaciones.sql` | `invitaciones_registro` y funciones de código |
| `0004_miembros.sql` | `miembros`, `miembro_agrupaciones`, `consentimientos_miembro`, `admin_users` |
| `0005_rls_rpc.sql` | RLS, RPC, vistas y permisos |
| `0006_tenores_bajos.sql` | Tabla `respuestas_tenores_bajos`, RLS y configuración del formulario |
| `0007_alta_segura.sql` | El alta exige que el correo de la sesión coincida con el del formulario |

## Tablas principales

- **`miembros`**: ficha del miembro enlazada a `auth.users` (`auth_user_id`).
  `username`, `dni` y `email` son únicos. `status`: `pendiente`, `activo`, `baja`.
- **`miembro_agrupaciones`**: hasta 3 agrupaciones/secciones por miembro
  (`orden` 1–3, sin duplicados).
- **`consentimientos_miembro`**: consentimiento RGPD versionado.
- **`invitaciones_registro`**: invitación nominativa. Guarda datos de precarga,
  caducidad (`expira_en`), uso (`usada_en`, `usada_por`) y revocación (`revocada_en`).
- **`admin_users`**: cuentas de Auth con rol de administración.
- **`catalogo_agrupaciones` / `catalogo_secciones`**: catálogo público de agrupaciones.
- **`form_settings` / `form_tokens`**: configuración y tokens de los formularios clásicos.

`miembros_ocgc` se conserva por compatibilidad, pero el censo nuevo vive en `miembros`.

## Vistas

- **`v_miembros_completo`**: ficha del miembro con su agrupación principal
  (`agrupacion_1`, `seccion_1`, …). La usa el admin y el área de miembros.
- **`v_invitaciones_estado`**: invitaciones con su estado calculado
  (`pendiente`, `usada`, `expirada`, `revocada`). La usa el admin.

## RPC

| Función | Uso |
|---|---|
| `catalogos_publicos()` | Catálogo de agrupaciones/secciones visibles |
| `validar_invitacion(p_codigo)` | Comprueba una invitación y devuelve sus datos |
| `username_disponible(p_username)` | Comprueba disponibilidad de usuario |
| `registrar_miembro(p_codigo, p_datos)` | Alta con sesión de Auth (producción) |
| `dev_registrar_miembro(p_codigo, p_datos)` | Alta en DEV sin enviar correo (crea el usuario confirmado) |
| `es_admin()` | Comprueba el rol del usuario actual |
| `validar_token_formulario(p_slug, p_token)` | Valida un enlace de grupo/nominal |
| `consumir_token_formulario(p_slug, p_token)` | Registra el uso de un token |

## RLS y seguridad

- `anon` solo puede leer catálogos visibles y la configuración pública de formularios.
- Los formularios públicos pueden insertar respuestas; los privados dependen del gate.
- `form_tokens` ya no es legible ni modificable por `anon`: solo administración.
- Un miembro autenticado solo ve su propia ficha; administración ve todo.
- Las funciones que escriben datos son `security definer` con `search_path` fijado.

## Seed

`supabase/seed.sql` (idempotente) crea:

- formularios: `asistencia` (grupo), `ensayos_tarde` (grupo), `coro_infantil` (público)
  y `registro` (invitación);
- convocatoria `tenores_bajos` (público, creada sin publicar);
- tokens de grupo `OCGC-GRUPO-ASISTENCIA-2026` y `OCGC-GRUPO-ENSAYOS-2026`;
- invitación de prueba `OCGC-TEST-0001` (se reinicia en cada aplicación);
- rol admin para la cuenta de DEV configurada.

## DEV local (Docker + Supabase CLI) vs producción

Para trabajar sin mantener un segundo proyecto DEV en la nube, puedes usar
Supabase en local con Docker:

1. Arranca Docker Desktop y levanta la instancia local (aplica `supabase/migrations/`
   y `supabase/seed.sql` automáticamente):
   ```powershell
   npm run db:local:start
   ```
2. Aplica también las utilidades solo-DEV (`supabase/dev/`) y sincroniza
   `assets/supabase-config.js` con el entorno local:
   ```powershell
   npm run db:apply:local
   npm run db:local:sync
   ```
3. Crea tu usuario administrador local en Supabase Studio (`http://127.0.0.1:54323`
   → **Authentication → Users**) y asígnale el rol:
   ```powershell
   node scripts/set-admin.mjs correo@dominio.com --local
   ```
4. Para detener o reiniciar desde cero la base de datos local:
   ```powershell
   npm run db:local:stop
   npm run db:local:reset
   ```

Producción sigue conectándose a su proyecto independiente en Supabase Cloud
mediante `npm run db:apply:prod` y los secretos de GitHub Actions.
