# Portal de participación OCGC

Portal estático de convocatorias y formularios de la Orquesta y Coro de Gran Canaria.
Funciona contra Supabase (Auth + Postgres) y está preparado para trabajar en local
sobre la rama `form_uni` sin tocar producción.

## Requisitos

- Node.js 22+
- Un proyecto de Supabase de **desarrollo** (DEV)
- Google Chrome instalado (Playwright usa el canal `chrome`)
- Opcional: Docker + Supabase CLI para una base local reproducible

## Arranque rápido

```bash
npm install
npm run dev
```

Abre <http://localhost:4173>.

`serve.json` desactiva las *clean URLs* de `serve` para que rutas como
`registro/index.html` carguen sus CSS/JS relativos correctamente.

> No abras las páginas con `file://`: los módulos ES, `fetch` y Supabase necesitan
> un servidor HTTP.

`assets/supabase-config.js` detecta `localhost`/`127.0.0.1` y usa la configuración
de **desarrollo**. Esta rama no se despliega.

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Sirve el portal en `http://localhost:4173` |
| `npm run test:unit` | Tests unitarios con `node:test` |
| `npm test` | Tests E2E con Playwright (arranca `serve` automáticamente) |
| `npm run db:apply` | Aplica migraciones + seed a DEV |
| `npm run db:apply:dev` | Igual, más utilidades exclusivas de DEV |

## Estructura

```text
index.html                  Portal central
admin.html / admin.js       Panel de administración
assets/                     Configuración, registro de formularios, gate y librerías
assets/lib/                 Clientes Supabase, validaciones, catálogos, invitaciones, UI
asistencia/                 Ficha de participación (acceso por grupo)
ensayos_tarde/              Encuesta de ensayos de tarde (acceso por grupo)
coro_infantil_ocgc/         Inscripciones Coro Infantil (módulo unificado, público)
tenores_bajos/              Convocatoria Tenores y Bajos (formulario público)
registro/                   Alta de miembros (invitación + wizard de 5 pasos)
acceso/                     Acceso de miembros y ficha propia
supabase/                   Migraciones, seed y funciones de DEV
scripts/                    Aplicador de migraciones
tests/                      Pruebas unitarias y E2E
```

La carpeta antigua `coro_infantil/` contiene un repositorio Git anidado y ya no se
usa. Está ignorada por Git; el módulo activo es `coro_infantil_ocgc/`.

## Base de datos

Las migraciones están en `supabase/migrations/`:

```text
0001_baseline_portal.sql     Tablas base (respuestas, form_settings, miembros_ocgc)
0002_catalogos.sql           Agrupaciones y secciones
0003_invitaciones.sql        Invitaciones nominativas
0004_miembros.sql            Censo nuevo: miembros + miembro_agrupaciones + consentimientos
0005_rls_rpc.sql             RLS, RPC, vistas y seguridad
0006_tenores_bajos.sql       Convocatoria de tenores y bajos
0007_alta_segura.sql         El alta exige que el correo de la sesión coincida
```

El seed (`supabase/seed.sql`) crea:

- los cuatro formularios (`asistencia`, `ensayos_tarde`, `coro_infantil`, `registro`)
  y la convocatoria `tenores_bajos` (creada cerrada, para activarla desde admin);
- los tokens de grupo locales `OCGC-GRUPO-ASISTENCIA-2026` y `OCGC-GRUPO-ENSAYOS-2026`;
- la invitación de prueba `OCGC-TEST-0001` (se resetea al aplicar el seed);
- el rol de administrador para la cuenta de DEV.

### Aplicar a DEV

Crea un `.env` en la raíz con:

```env
SUPABASE_URL_DEV=https://<ref>.supabase.co
SUPABASE_PROJECT_PASSWORD_DEV=<contraseña-de-base-de-datos>
```

Y ejecuta:

```bash
npm run db:apply:dev
```

El script es idempotente. Si añades políticas nuevas, incluye
`drop policy if exists` antes de `create policy`.

### Aplicar a PRODUCCIÓN

Añade también al `.env`:

```env
SUPABASE_URL_PROD=https://<ref-prod>.supabase.co
SUPABASE_PROJECT_PASSWORD_PROD=<contraseña-de-base-de-datos>
```

Y ejecuta:

```bash
npm run db:apply:prod:check   # muestra qué se aplicaría, sin conectar
npm run db:apply:prod
```

En producción se aplican las migraciones y `supabase/prod/seed.sql` (formularios
**cerrados**, sin invitaciones ni tokens de prueba). Nunca se aplica el seed de
desarrollo ni `supabase/dev/`.

### Supabase CLI (alternativa)

```bash
npx supabase link --project-ref <ref-dev>
npx supabase db push
npx supabase db reset   # base local
```

## Alta de miembros

1. Administración crea una invitación en **admin.html → Invitaciones de Alta**.
2. Se comparte el enlace `registro/index.html?code=OCGC-XXXX-XXXX`.
3. El wizard valida el código por RPC, precarga los datos y recorre 5 pasos.
4. Al confirmar, la invitación se quema y el miembro puede entrar en
   `acceso/index.html` con su correo y contraseña.

En **DEV** el alta usa `dev_registrar_miembro`, que crea el usuario de Auth ya
confirmado y no envía correo (el proyecto DEV tiene el envío limitado). En
**producción** el wizard crea la cuenta con `auth.signUp` y completa la ficha con
`registrar_miembro`:

- si la confirmación de correo está desactivada, la sesión se crea al momento y
  el alta termina en el mismo paso;
- si está activada, se guarda el borrador 48 h y el alta se reanuda al volver
  desde el enlace del correo (`?code=...&confirm=1`).

## Seguridad

- `form_tokens` ya no es legible por `anon`; el gate valida y consume tokens por RPC.
- El gate falla cerrado si no puede leer la configuración o validar el enlace.
- RLS: los miembros solo ven su propia ficha; administración se comprueba con
  `es_admin()` y la tabla `admin_users`.
- No se incluyen credenciales reales: `.env`, `assets/dev-auth.js` y `.tmp/` están
  ignorados por Git.

## Tests

```bash
npm run test:unit   # validaciones, estructura y migraciones
npm test            # portal, acceso, admin, registro y Coro Infantil
```

Los E2E levantan `serve` en el puerto `4173` y usan Chrome en modo headless. La
prueba de invitación válida consume `OCGC-TEST-0001` solo si se completa el alta;
para reiniciarla, vuelve a aplicar el seed.

## Estado

- Rama de trabajo: `form_uni`.
- No se despliega a producción desde esta rama.
- Pendiente de confirmar con el usuario: significado exacto de `hasCertificate` y
  diferencia entre `municipio` y `empadronamiento`.
