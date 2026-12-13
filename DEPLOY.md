# Despliegue a producción

Runbook para publicar el portal en GitHub Pages con el proyecto Supabase de
producción.

## 0. Requisitos

- `.env` en la raíz (no se sube a Git) con:

  ```env
  SUPABASE_URL_PROD=https://<ref-prod>.supabase.co
  SUPABASE_PROJECT_PASSWORD_PROD=<contraseña-de-base-de-datos>
  SUPABASE_PUBLISHABLE_KEY_PROD=<clave-publicable>
  ```

- Si el pooler no está en `eu-west-1`, añade también el host que muestra
  Supabase en **Connect → Session pooler**:

  ```env
  SUPABASE_DB_HOST_PROD=aws-0-<region>.pooler.supabase.com
  ```

## 1. Base de datos

```bash
npm run db:apply:prod:check   # revisa los archivos, sin conectar
npm run db:apply:prod         # migraciones + supabase/prod/seed.sql
```

Esto deja las tablas, RLS, RPC y los cinco formularios **cerrados**, sin
invitaciones ni tokens de prueba.

Comprobación rápida en el SQL Editor:

```sql
select slug, published, access_type from public.form_settings order by slug;
```

## 2. Administrador

1. Supabase → **Authentication → Users** → crea el usuario admin (correo y
   contraseña) y confírmalo, o envíale una invitación.
2. Ejecuta:

   ```bash
   npm run admin:set -- correo@dominio.com --prod
   ```

## 3. Auth en Supabase

- **Authentication → URL Configuration**
  - Site URL: la URL publicada (por ejemplo
    `https://<usuario>.github.io/<repo>/`).
  - Redirect URLs: la misma URL y `https://<usuario>.github.io/<repo>/registro/index.html`.
- **Authentication → Providers → Email**
  - Confirma si quieres exigir verificación de correo. El alta funciona en ambos
    casos:
    - desactivada → la cuenta se crea con sesión y el alta termina al momento;
    - activada → se envía un enlace y el alta se reanuda al volver.
- **SMTP propio** (recomendado): el correo integrado tiene un límite muy bajo.
- Plantillas de confirmación y recuperación con el branding de la OCGC.

## 4. Secretos de GitHub

En el repositorio → **Settings → Secrets and variables → Actions**:

| Secreto | Valor |
|---|---|
| `SUPABASE_URL` | URL del proyecto de producción (Cloud) |
| `SUPABASE_ANON_KEY` | Clave publicable de producción (`sb_publishable_...`) |
| `SUPABASE_MINORS_URL` | *(Opcional, servidor propio)* URL HTTPS del Supabase Self-Hosted para formularios de menores |
| `SUPABASE_MINORS_ANON_KEY` | *(Opcional, servidor propio)* Clave `ANON_KEY` del Supabase Self-Hosted para menores |
| `ADMIN_PATH` | *(Recomendado)* Nombre no predecible para el archivo del panel admin en producción (p. ej. `panel-ocgc-9f3k2m8x`) |

Y en **Settings → Pages**: Source = **GitHub Actions**.

## 5. Validar el build localmente

```bash
SUPABASE_URL=https://<ref-prod>.supabase.co \
SUPABASE_ANON_KEY=<clave-publicable> \
node scripts/build-site.mjs

npx serve -l 4174 _site
```

`_site` solo contiene el portal: no incluye `supabase/`, `tests/`, `scripts/`,
`.env` ni documentación. El script falla si faltan los secretos y borra las
credenciales del proyecto DEV del archivo publicado.

## 6. Publicar

1. Commit y push de la rama.
2. Merge a `main` (o PR).
3. El workflow `.github/workflows/static.yml` construye `_site` y lo publica.
4. Comprueba en la URL publicada:
   - portada, formularios y gates;
   - login del panel y cambio de estado de un formulario;
   - un envío real en cada formulario activo;
   - que las respuestas no se pueden leer con la clave pública.

## 7. Después del despliegue

- Abrir los formularios desde **admin.html → Control de Formularios**.
- Crear los enlaces de grupo reales y las invitaciones nominales.
- Rollback: revertir el commit en `main`; Pages vuelve a desplegar.

## Notas

- `npm run db:apply` (sin sufijo) sigue apuntando a DEV.
- El seed de desarrollo (`supabase/seed.sql`) nunca se aplica en producción.
- `supabase/dev/` contiene funciones solo-DEV y no forma parte del despliegue.
