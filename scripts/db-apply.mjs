#!/usr/bin/env node
/**
 * Aplica las migraciones SQL a un proyecto Supabase.
 *
 *   node scripts/db-apply.mjs              # DEV: migraciones + seed
 *   node scripts/db-apply.mjs --dev        # además, utilidades solo-dev
 *   node scripts/db-apply.mjs --local      # DEV LOCAL (Docker): Postgres en 127.0.0.1:54322
 *   node scripts/db-apply.mjs --server     # SERVIDOR PROPIO ('local'): migraciones + supabase/prod/seed.sql
 *   node scripts/db-apply.mjs --prod       # PRODUCCIÓN (Cloud): migraciones + supabase/prod/seed.sql
 *   node scripts/db-apply.mjs --dry-run    # solo muestra qué se aplicaría
 *
 * Variables de .env:
 *   DEV    → SUPABASE_PROJECT_PASSWORD_DEV, SUPABASE_URL_DEV
 *   PROD   → SUPABASE_PROJECT_PASSWORD_PROD, SUPABASE_URL_PROD
 *   SERVER → SUPABASE_PROJECT_PASSWORD_SERVER, SUPABASE_URL_SERVER
 *
 * Opcionales (si el pooler no está en eu-west-1, o IP/puerto del servidor propio):
 *   SUPABASE_DB_HOST_DEV / SUPABASE_DB_HOST_PROD / SUPABASE_DB_HOST_SERVER
 *   SUPABASE_DB_PORT_DEV / SUPABASE_DB_PORT_PROD / SUPABASE_DB_PORT_SERVER
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const isProd = args.has('--prod');
const isServer = args.has('--server');
const isLocalFlag = args.has('--local');
const isDryRun = args.has('--dry-run');
const envSuffix = isProd ? 'PROD' : (isServer ? 'SERVER' : 'DEV');

const envPath = path.join(root, '.env');
const env = fs.existsSync(envPath)
    ? Object.fromEntries(
        fs.readFileSync(envPath, 'utf8')
            .split(/\r?\n/)
            .filter(line => line.includes('=') && !line.trim().startsWith('#'))
            .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()])
    )
    : {};

if (!fs.existsSync(envPath) && !isLocalFlag) {
    console.error('No existe .env en la raíz del proyecto.');
    process.exit(1);
}

const projectUrl = env[`SUPABASE_URL_${envSuffix}`] || (isLocalFlag ? 'http://127.0.0.1:54321' : '');
const isLocalTarget = !isProd && !isServer && (isLocalFlag || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(projectUrl));
const envLabel = isProd
    ? 'PRODUCCIÓN (Cloud)'
    : (isServer ? 'SERVIDOR PROPIO (Local)' : (isLocalTarget ? 'DESARROLLO LOCAL (Docker)' : 'DESARROLLO'));

const password = isLocalTarget
    ? (env.SUPABASE_PROJECT_PASSWORD_LOCAL || 'postgres')
    : env[`SUPABASE_PROJECT_PASSWORD_${envSuffix}`];

if (!password) {
    console.error(`Falta SUPABASE_PROJECT_PASSWORD_${envSuffix} en .env.`);
    process.exit(1);
}
if (!projectUrl) {
    console.error(`Falta SUPABASE_URL_${envSuffix} en .env.`);
    process.exit(1);
}

const projectRef = isLocalTarget ? 'local' : (isServer ? 'server' : projectUrl.replace('https://', '').split('.')[0]);
const host = isLocalTarget
    ? (process.env.SUPABASE_DB_HOST_LOCAL || env.SUPABASE_DB_HOST_LOCAL || '127.0.0.1')
    : (process.env[`SUPABASE_DB_HOST_${envSuffix}`]
        || env[`SUPABASE_DB_HOST_${envSuffix}`]
        || process.env.SUPABASE_DB_HOST
        || 'aws-0-eu-west-1.pooler.supabase.com');
const port = isLocalTarget
    ? Number(process.env.SUPABASE_DB_PORT_LOCAL || env.SUPABASE_DB_PORT_LOCAL || 54322)
    : Number(
        process.env[`SUPABASE_DB_PORT_${envSuffix}`]
        || env[`SUPABASE_DB_PORT_${envSuffix}`]
        || process.env.SUPABASE_DB_PORT
        || (isServer ? 5432 : 5432)
    );

const migrationsDir = path.join(root, 'supabase', 'migrations');
const sqlFiles = fs.readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort()
    .map(f => path.join(migrationsDir, f));

// El seed de desarrollo publica formularios y crea datos de prueba:
// en producción (Cloud) y en el servidor propio se usa el seed cerrado.
if (isProd || isServer) {
    sqlFiles.push(path.join(root, 'supabase', 'prod', 'seed.sql'));
} else {
    sqlFiles.push(path.join(root, 'supabase', 'seed.sql'));
    const devDir = path.join(root, 'supabase', 'dev');
    if (args.has('--dev') && fs.existsSync(devDir)) {
        sqlFiles.push(...fs.readdirSync(devDir)
            .filter(f => f.endsWith('.sql'))
            .sort()
            .map(f => path.join(devDir, f)));
    }
}

console.log(`Entorno: ${envLabel} (${projectRef})`);
console.log(`Archivos a aplicar: ${sqlFiles.length}`);
sqlFiles.forEach(file => console.log(`  · ${path.relative(root, file)}`));

if (isDryRun) {
    console.log('\nDry-run: no se ha conectado a la base de datos.');
    process.exit(0);
}

const client = new pg.Client({
    host,
    port,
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
    console.log(`\nConectado a ${host} (${projectRef}).`);

    for (const file of sqlFiles) {
        const sql = fs.readFileSync(file, 'utf8');
        process.stdout.write(`→ ${path.relative(root, file)} ... `);
        await client.query(sql);
        console.log('ok');
    }

    console.log(`\nBase de datos de ${envLabel} actualizada.`);
} catch (error) {
    console.error('\nError aplicando migraciones:', error.message);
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
