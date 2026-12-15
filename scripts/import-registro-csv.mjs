#!/usr/bin/env node
/**
 * Importa un CSV exportado desde `admin.html` ("Exportar CSV (BD) y purgar")
 * hacia la tabla `public.respuestas_registro_coro_infantil` de desarrollo local
 * o del servidor propio, evitando duplicados mediante `ON CONFLICT (id) DO NOTHING`.
 *
 *   node scripts/import-registro-csv.mjs ruta/al/backup_registro_coro_infantil.csv --local
 *   node scripts/import-registro-csv.mjs ruta/al/backup_registro_coro_infantil.csv --server
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const isServer = args.includes('--server');
const isLocal = args.includes('--local') || !isServer;
const csvArg = args.find(a => !a.startsWith('--'));

if (!csvArg) {
    console.error('Uso: node scripts/import-registro-csv.mjs <archivo.csv> [--local | --server]');
    process.exit(1);
}

const csvPath = path.resolve(process.cwd(), csvArg);
if (!fs.existsSync(csvPath)) {
    console.error(`No existe el archivo: ${csvPath}`);
    process.exit(1);
}

const envPath = path.join(root, '.env');
const env = fs.existsSync(envPath)
    ? Object.fromEntries(
        fs.readFileSync(envPath, 'utf8')
            .split(/\r?\n/)
            .filter(line => line.includes('=') && !line.trim().startsWith('#'))
            .map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()])
    )
    : {};

function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (inQuotes) {
            if (ch === '"' && text[i + 1] === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                inQuotes = false;
            } else {
                field += ch;
            }
        } else if (ch === '"') {
            inQuotes = true;
        } else if (ch === ',') {
            row.push(field);
            field = '';
        } else if (ch === '\r' || ch === '\n') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(field);
            if (row.some(c => c !== '')) rows.push(row);
            row = [];
            field = '';
        } else {
            field += ch;
        }
    }
    if (field.length > 0 || row.length > 0) {
        row.push(field);
        if (row.some(c => c !== '')) rows.push(row);
    }
    return rows;
}

const raw = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
const parsed = parseCsv(raw);
if (parsed.length < 2) {
    console.log('El CSV no contiene filas para importar.');
    process.exit(0);
}

const ALLOWED_COLUMNS = new Set([
    'id', 'created_at', 'guardian_name', 'guardian_dni', 'guardian_relationship',
    'guardian_phone', 'guardian_email', 'emergency_phone',
    'guardian2_name', 'guardian2_dni', 'guardian2_relationship', 'guardian2_phone', 'guardian2_email',
    'child_name', 'child_dni', 'birth_date', 'choir_experience', 'choirs_participated',
    'medical_notes', 'other_observations', 'authorization_accepted', 'data_protection_accepted'
]);

const headers = parsed[0].map(h => h.trim());
const validIndexes = headers
    .map((h, i) => (ALLOWED_COLUMNS.has(h) ? i : -1))
    .filter(i => i >= 0);

if (validIndexes.length === 0 || !headers.includes('id')) {
    console.error('El CSV no tiene una cabecera válida de `respuestas_registro_coro_infantil`.');
    process.exit(1);
}

const cols = validIndexes.map(i => headers[i]);
const client = new pg.Client(
    isServer
        ? {
            host: env.SUPABASE_DB_HOST_SERVER || '127.0.0.1',
            port: Number(env.SUPABASE_DB_PORT_SERVER || 5432),
            user: env.SUPABASE_DB_USER_SERVER || 'postgres.your-tenant-id',
            password: env.SUPABASE_PROJECT_PASSWORD_SERVER,
            database: 'postgres',
            ssl: false,
            connectionTimeoutMillis: 15000
        }
        : {
            host: env.SUPABASE_DB_HOST_LOCAL || '127.0.0.1',
            port: Number(env.SUPABASE_DB_PORT_LOCAL || 54322),
            user: 'postgres',
            password: env.SUPABASE_PROJECT_PASSWORD_LOCAL || 'postgres',
            database: 'postgres',
            ssl: false,
            connectionTimeoutMillis: 15000
        }
);

const BOOLEAN_COLS = new Set(['choir_experience', 'authorization_accepted', 'data_protection_accepted']);

try {
    await client.connect();
    let inserted = 0;

    const placeholders = cols.map((_, idx) => `$${idx + 1}`).join(', ');
    const sql = `insert into public.respuestas_registro_coro_infantil (${cols.join(', ')}) values (${placeholders}) on conflict (id) do nothing`;

    for (const row of parsed.slice(1)) {
        const values = validIndexes.map((idx, pos) => {
            const col = cols[pos];
            const val = row[idx] ?? '';
            if (val === '') return null;
            if (BOOLEAN_COLS.has(col)) return val === 'true' || val === 't' || val === '1';
            return val;
        });

        const res = await client.query(sql, values);
        inserted += res.rowCount || 0;
    }

    console.log(`Importación completada (${isServer ? 'SERVIDOR PROPIO' : 'DEV LOCAL'}): ${inserted} fila(s) nuevas de ${parsed.length - 1}.`);
} finally {
    await client.end().catch(() => {});
}
