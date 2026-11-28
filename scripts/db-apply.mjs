#!/usr/bin/env node
/**
 * Aplica las migraciones SQL al proyecto Supabase de DESARROLLO usando la
 * contraseña de base de datos del archivo .env de la raíz.
 *
 *   node scripts/db-apply.mjs           # migraciones + seed
 *   node scripts/db-apply.mjs --dev     # además, utilidades solo-dev
 *
 * Requiere:
 *   SUPABASE_PROJECT_PASSWORD_DEV
 *   SUPABASE_DB_HOST (opcional; por defecto pooler eu-west-1)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envPath = path.join(root, '.env');
if (!fs.existsSync(envPath)) {
    console.error('No existe .env en la raíz del proyecto.');
    process.exit(1);
}

const env = Object.fromEntries(
    fs.readFileSync(envPath, 'utf8')
        .split(/\r?\n/)
        .filter(line => line.includes('=') && !line.trim().startsWith('#'))
        .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
);

const password = env.SUPABASE_PROJECT_PASSWORD_DEV;
if (!password) {
    console.error('Falta SUPABASE_PROJECT_PASSWORD_DEV en .env.');
    process.exit(1);
}

const projectRef = (env.SUPABASE_URL_DEV || '').replace('https://', '').split('.')[0];
if (!projectRef) {
    console.error('Falta SUPABASE_URL_DEV en .env.');
    process.exit(1);
}

const host = process.env.SUPABASE_DB_HOST || 'aws-0-eu-west-1.pooler.supabase.com';

const client = new pg.Client({
    host,
    port: Number(process.env.SUPABASE_DB_PORT || 5432),
    user: `postgres.${projectRef}`,
    password,
    database: 'postgres',
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000
});

const sqlFiles = [
    ...fs.readdirSync(path.join(root, 'supabase', 'migrations'))
        .filter(f => f.endsWith('.sql'))
        .sort()
        .map(f => path.join(root, 'supabase', 'migrations', f)),
    path.join(root, 'supabase', 'seed.sql')
];

if (process.argv.includes('--dev')) {
    const devDir = path.join(root, 'supabase', 'dev');
    if (fs.existsSync(devDir)) {
        sqlFiles.push(...fs.readdirSync(devDir)
            .filter(f => f.endsWith('.sql'))
            .sort()
            .map(f => path.join(devDir, f)));
    }
}

try {
    await client.connect();
    console.log(`Conectado a ${host} (${projectRef}).`);

    for (const file of sqlFiles) {
        const sql = fs.readFileSync(file, 'utf8');
        process.stdout.write(`→ ${path.relative(root, file)} ... `);
        await client.query(sql);
        console.log('ok');
    }

    console.log('\nBase de datos actualizada.');
} catch (error) {
    console.error('\nError aplicando migraciones:', error.message);
    process.exitCode = 1;
} finally {
    await client.end().catch(() => {});
}
