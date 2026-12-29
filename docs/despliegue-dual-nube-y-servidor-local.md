# Despliegue Dual: Base de Datos en la Nube y Servidor Propio · OCGC

Guía completa para configurar, desplegar y alternar en cualquier momento los
formularios entre **Supabase Cloud** (nube) y **Supabase Self-Hosted** (tu
servidor casero Linux / Proxmox), manteniendo un único portal estático en
GitHub Pages.

---

## 1. Cómo decidir a qué base de datos va cada formulario

El destino de cada formulario (`'cloud'` o `'local'`) se controla directamente
desde el **Panel de Administración (`admin.html` → Control de Formularios)**,
guardándose en la columna **`form_settings.db_target`** (migración `0009`):

| Valor de `db_target` | Destino en producción | Destino en desarrollo (`localhost`) |
|---|---|---|
| `'cloud'` *(por defecto)* | Supabase Cloud (`SUPABASE_URL`) | Supabase Docker de desarrollo (`127.0.0.1:54321`) |
| `'local'` | Servidor propio (`SUPABASE_LOCAL_URL`, o fallback automático a `cloud` si no está configurado) | Supabase Docker de desarrollo (`127.0.0.1:54321`) |

### Cambiar un formulario de base de datos en cualquier momento

Siempre que la tabla SQL del formulario exista en la base de datos de destino:

1. Entra en `admin.html` → **Control de Formularios**.
2. En la tarjeta del formulario, cambia el desplegable **Base de datos** entre:
   - `☁️ Nube (Cloud)` (`cloud`)
   - `🖥️ Local (Servidor propio)` (`local`)
3. El cambio se guarda en vivo en `form_settings.db_target` **sin necesidad de
   tocar código ni volver a desplegar GitHub Pages**.
4. Si el servidor propio (`local`) no está disponible en ese momento, el portal y
   los formularios que apunten a él mostrarán un aviso de servicio temporalmente
   no disponible y el panel bloqueará el cambio de nuevos formularios a `local`
   hasta que vuelva a responder.

*(Nota: recuerda que cada base de datos tiene sus propios registros, estado de
tokens y webhooks de correo si aplica.)*

---

## 2. Configuración de la Base de Datos en la Nube (Supabase Cloud)

### 2.1. Aplicar migraciones y seed inicial
En tu `.env` de la raíz del proyecto:

```env
SUPABASE_URL_PROD=https://<ref-prod>.supabase.co
SUPABASE_PROJECT_PASSWORD_PROD=<contraseña-bd-cloud>
SUPABASE_PUBLISHABLE_KEY_PROD=<clave-publicable-cloud>
SUPABASE_DB_HOST_PROD=aws-1-<region>.pooler.supabase.com
```

Comandos:
```powershell
npm run db:apply:prod:check
npm run db:apply:prod
node scripts/set-admin.mjs correo@dominio.com --prod
```

### 2.2. Edge Function y Webhooks de correo (Cloud)
1. Enlaza el proyecto o usa `SUPABASE_ACCESS_TOKEN` en `.env`:
   ```powershell
   npx --yes supabase link --project-ref <ref-prod>
   npx --yes supabase secrets set --env-file supabase/.env
   npx --yes supabase functions deploy send-confirmation-email --no-verify-jwt
   ```
   > `supabase/.env` debe contener solo variables de Cloud y **un único `WEBHOOK_SECRET` activo**. Si el archivo tiene varias líneas `WEBHOOK_SECRET`, `secrets set` usa la última y puede dejar los webhooks con un secreto distinto al de la función (error `401 Unauthorized`). Las variables del servidor propio van en el `.env` de ese servidor, no en `supabase/.env`.
2. En **Supabase Dashboard → Integrations → Webhooks**, crea los webhooks `Insert` (`POST` a `https://<ref-prod>.supabase.co/functions/v1/send-confirmation-email` con cabecera `x-webhook-secret` igual al `WEBHOOK_SECRET` de Cloud) para las tablas que vivan en Cloud y envíen correo (`respuestas_tenores_bajos`, `inscripciones_coro_infantil`, `respuestas_registro_coro_infantil`, `pruebas_coro`; añade aquí la tabla de cada formulario nuevo que deba enviar correo). Cada tabla nueva necesita además su constructor y rama `payload.table` en `supabase/functions/send-confirmation-email/index.ts`; el procedimiento completo está en `docs/guia-crear-formulario-modular.md` (sección 5).
3. Tras cambiar el secreto, actualiza también la cabecera `x-webhook-secret` de todos los webhooks existentes o devolverán `401 Unauthorized`.

---

## 3. Configuración del Servidor Propio (Supabase Self-Hosted)

### 3.1. Requisitos de hardware y red
- **Equipo:** Mini PC o PC casero x86_64 (mínimo 8 GB RAM en Linux directo o 16 GB RAM si usas Proxmox + VM Ubuntu Server 24.04, disco SSD NVMe/SATA y cable Ethernet).
- **HTTPS obligatorio:** GitHub Pages sirve por `https://`, por lo que el servidor debe responder por HTTPS mediante un dominio o subdominio fijo (por ejemplo `https://menores-api.orquestacomunitariagc.es` usando **Cloudflare Tunnel `cloudflared`** apuntando a `http://localhost:8000`, sin abrir puertos en el router).

### 3.2. Instalar y levantar Supabase Docker en el servidor
```bash
git clone --depth 1 https://github.com/supabase/supabase
cd supabase/docker
cp .env.example .env
```

Genera claves criptográficas consistentes (`JWT_SECRET`, `ANON_KEY` y `SERVICE_ROLE_KEY` firmados con ese `JWT_SECRET`, `POSTGRES_PASSWORD`, `DASHBOARD_PASSWORD`, `SECRET_KEY_BASE`, `VAULT_ENC_KEY` y `WEBHOOK_SECRET`) ejecutando este comando con Node.js:

```bash
node -e '
const c = require("crypto");
const b = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sign = (p, s) => { const h=b({alg:"HS256",typ:"JWT"}), d=b(p); return `${h}.${d}.${c.createHmac("sha256",s).update(`${h}.${d}`).digest("base64url")}`; };
const j = c.randomBytes(32).toString("hex"), now = Math.floor(Date.now()/1000), exp = now + 315360000;
console.log("POSTGRES_PASSWORD=" + c.randomBytes(24).toString("base64url"));
console.log("JWT_SECRET=" + j);
console.log("ANON_KEY=" + sign({role:"anon",iss:"supabase",iat:now,exp}, j));
console.log("SERVICE_ROLE_KEY=" + sign({role:"service_role",iss:"supabase",iat:now,exp}, j));
console.log("DASHBOARD_PASSWORD=" + c.randomBytes(18).toString("base64url"));
console.log("SECRET_KEY_BASE=" + c.randomBytes(32).toString("hex"));
console.log("VAULT_ENC_KEY=" + c.randomBytes(16).toString("hex"));
console.log("WEBHOOK_SECRET=" + c.randomBytes(32).toString("hex"));
'
```

Añade también en `supabase/docker/.env`:
```env
SITE_URL=https://<usuario>.github.io/<repo>/
API_EXTERNAL_URL=https://menores-api.orquestacomunitariagc.es
SUPABASE_PUBLIC_URL=https://menores-api.orquestacomunitariagc.es

SMTP_HOST=smtps.aruba.it
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=tu_correo@orquestacomunitariagc.es
SMTP_PASS=<contraseña-aruba>
SMTP_FROM_EMAIL=tu_correo@orquestacomunitariagc.es
SMTP_FROM_NAME=Orquesta y Coro de Gran Canaria
```

### 3.3. Copiar la Edge Function de correo al servidor
Desde tu PC Windows (por SSH/SCP):
```powershell
scp -r "supabase\functions\send-confirmation-email" usuario@IP_SERVIDOR:~/supabase/docker/volumes/functions/
```

En `supabase/docker/docker-compose.yml`, dentro del servicio `functions:` → `environment:`, añade:
```yaml
      SMTP_HOST: ${SMTP_HOST}
      SMTP_PORT: ${SMTP_PORT}
      SMTP_SECURE: ${SMTP_SECURE}
      SMTP_USER: ${SMTP_USER}
      SMTP_PASS: ${SMTP_PASS}
      SMTP_FROM_EMAIL: ${SMTP_FROM_EMAIL}
      SMTP_FROM_NAME: ${SMTP_FROM_NAME}
      WEBHOOK_SECRET: ${WEBHOOK_SECRET}
```

Arranca el stack:
```bash
docker compose pull
docker compose up -d
```

### 3.4. Aplicar migraciones, triggers de correo y admin en el servidor
En tu `.env` local de trabajo:
```env
SUPABASE_URL_SERVER=https://local-db.orquestacomunitariagc.es
SUPABASE_PROJECT_PASSWORD_SERVER=<POSTGRES_PASSWORD-del-servidor>
SUPABASE_DB_HOST_SERVER=<IP-o-dominio-del-servidor>
SUPABASE_DB_PORT_SERVER=5432
# Obligatorio si conectas a través del pooler (Supavisor) de Supabase Docker:
SUPABASE_DB_USER_SERVER=postgres.<POOLER_TENANT_ID>
```
*(El valor `POOLER_TENANT_ID` está definido en el `.env` de `supabase/docker/.env` del servidor. Para entrar en **Supabase Studio**, usa `DASHBOARD_USERNAME` y `DASHBOARD_PASSWORD` de ese mismo `.env`.)*

Ejecuta desde tu PC:
```powershell
npm run db:apply:server:check
npm run db:apply:server
```

Después:
1. Abre `supabase/local_server/0001_local_server_email_webhook.sql`, sustituye `REEMPLAZAR_CON_WEBHOOK_SECRET` por tu `WEBHOOK_SECRET` y ejecútalo en el **SQL Editor** de Supabase Studio del servidor.
2. Crea el usuario administrador (con el mismo email y contraseña que en Cloud) en **Authentication → Users** del servidor y ejecuta:
   ```powershell
   node scripts/set-admin.mjs correo@dominio.com --server
   ```

---

## 4. Despliegue de la Web (GitHub Pages)

En el repositorio de GitHub → **Settings → Secrets and variables → Actions**:

| Secreto | Requerido | Valor |
|---|---|---|
| `SUPABASE_URL` | Sí | URL de Supabase Cloud |
| `SUPABASE_ANON_KEY` | Sí | Clave publicable de Supabase Cloud |
| `ADMIN_PATH` | Recomendado | Nombre de ruta no predecible del panel admin |
| `SUPABASE_LOCAL_URL` | Solo si usas servidor propio | URL HTTPS del servidor propio (`https://local-api...`) |
| `SUPABASE_LOCAL_ANON_KEY` | Solo si usas servidor propio | `ANON_KEY` de `supabase/docker/.env` |

> Si `SUPABASE_LOCAL_URL` y `SUPABASE_LOCAL_ANON_KEY` **no están definidos**,
> el sistema hace fallback automático a `SUPABASE_URL` / `SUPABASE_ANON_KEY`
> (Cloud) sin romper la web.

---

## 5. Minimizar la permanencia de datos en la nube (Exportar CSV y purgar)

Si `registro_coro_infantil` está apuntando temporalmente a **Cloud**, puedes
retirar los registros diariamente para que no permanezcan en la nube:

1. Entra en `admin.html` → pestaña **📝👶 Registro Coro Infantil**.
2. Pulsa **📥 Exportar CSV (BD) y purgar**:
   - Se descargará un CSV estándar compatible con PostgreSQL (`backup_registro_coro_infantil_<fecha>.csv`) con todas las columnas brutas (incluyendo `id` y `created_at`).
   - Tras confirmar que el archivo se guardó en tu equipo, el panel elimina esos registros de la base de datos en la nube (mediante la política RLS `DELETE` de administración de la migración `0010`).
3. Cuando quieras cargar ese CSV diario en tu base de datos de desarrollo local o en el servidor propio (sin duplicar registros ya importados):
   ```powershell
   npm run db:import:registro -- ruta\al\backup_registro_coro_infantil_....csv --local
   # o para el servidor propio:
   npm run db:import:registro -- ruta\al\backup_registro_coro_infantil_....csv --server
   ```

Al hacer `git push origin main`, `.github/workflows/static.yml` ejecuta
`node scripts/build-site.mjs` y publica `_site/` en GitHub Pages.
