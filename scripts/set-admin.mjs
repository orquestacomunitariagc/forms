#!/usr/bin/env node
/**
 * Da permisos de administración a un usuario que ya existe en Supabase Auth.
 *
 *   node scripts/set-admin.mjs correo@dominio.com           # DEV
 *   node scripts/set-admin.mjs correo@dominio.com --local   # DEV LOCAL (Docker)
 *   node scripts/set-admin.mjs correo@dominio.com --server  # SERVIDOR PROPIO ('local')
 *   node scripts/set-admin.mjs correo@dominio.com --prod    # PRODUCCIÓN (Cloud)
 *
 * Requiere las mismas variables de .env que scripts/db-apply.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const isProd = args.includes('--prod');
const isServer = args.includes('--server');
const isLocalFlag = args.includes('--local');
const email = args.find(arg => !arg.startsWith('--'));
const envSuffix = isProd ? 'PROD' : (isServer ? 'SERVER' : 'DEV');

if (!email || !email.includes('@')) {
    console.error('Uso: node scripts/set-admin.mjs correo@dominio.com [--local | --server | --prod]');
    process.exit(1);
}

const envPath = path.join(root, '.env');
if (!fs.existsSync(envPath) && !isLocalFlag) {
    console.error('No existe .env en la raíz del proyecto.');
    process.exit(1);
}

const env = fs.existsSync(envPath)
    ? Object.fromEntries(
        fs.readFileSync(envPath, 'utf8')
            .split(/\r?\n/)
            .filter(line => line.includes('=') && !line.trim().startsWith('#'))
            .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()])
    )
    : {};

const projectUrl = env[`SUPABASE_URL_${envSuffix}`] || (isLocalFlag ? 'http://127.0.0.1:54321' : '');
const isLocalTarget = !isProd && !isServer && (isLocalFlag || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(projectUrl));
const password = isLocalTarget
    ? (env.SUPABASE_PROJECT_PASSWORD_LOCAL || 'postgres')
    : env[`SUPABASE_PROJECT_PASSWORD_${envSuffix}`];

if (!password || !projectUrl) {
    console.error(`Faltan SUPABASE_PROJECT_PASSWORD_${envSuffix} o SUPABASE_URL_${envSuffix} en .env.`);
    process.exit(1);
}

const projectRef = isLocalTarget ? 'local' : (isServer ? 'server' : projectUrl.replace('https://', '').split('.')[0]);
const host = isLocalTarget
    ? (process.env.SUPABASE_DB_HOST_LOCAL || env.SUPABASE_DB_HOST_LOCAL || '127.0.0.1')
    : (process.env[`SUPABASE_DB_HOST_${envSuffix}`]
        || env[`SUPABASE_DB_HOST_${envSuffix}`]
        || process.env.SUPABASE_DB_HOST
        || 'aws-0-eu-west-1.pooler.supabase.com');

const client = new pg.Client({
    host,
    port: isLocalTarget
        ? Number(env.SUPABASE_DB_PORT_LOCAL || 54322)
        : Number(env[`SUPABASE_DB_PORT_${envSuffix}`] || 5432),
    user: isLocalTarget
        ? 'postgres'
        : (isServer
            ? (process.env.SUPABASE_DB_USER_SERVER || env.SUPABASE_DB_USER_SERVER || 'postgres.your-tenant-id')
            : `postgres.${projectRef}`),
    password,
    database: 'postgres',
    ssl: (isLocalTarget || isServer) ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000
});

try {
    await client.connect();

    const { rows } = await client.query(
        'select id, email from auth.users where lower(email) = lower($1) limit 1',
        [email]
    );

    if (rows.length === 0) {
        console.error(`No existe ningún usuario con el correo ${email} en ${isProd ? 'PRODUCCIÓN' : 'DEV'}.`);
        console.error('Créalo primero en Supabase → Authentication → Users y vuelve a ejecutar este script.');
        process.exitCode = 1;
    } else {
        await client.query(
            `insert into public.admin_users (user_id, role)
             values ($1, 'admin')
             on conflict (user_id) do update set role = 'admin'`,
            [rows[0].id]
        );
        console.log(`Administrador configurado: ${rows[0].email} (${isProd ? 'PRODUCCIÓN' : 'DEV'}).`);
    }
} catch (error) {
    console.error('Error configurando el administrador:', error.message);
    if (/tenant|user|not found|ENOTFOUND/i.test(error.message)) {
        console.error(
            'Sugerencia: copia el host del "Session pooler" en Supabase → Connect' +
            ` y defínelo como SUPABASE_DB_HOST_${envSuffix} en .env.`
        );
    }
    process.exitCode = 1;
} finally {
    await client.end().catch(() => {});
}
