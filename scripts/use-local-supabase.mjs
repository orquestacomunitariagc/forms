#!/usr/bin/env node
/**
 * Sincroniza el entorno DEV local con la instancia de Supabase corriendo en Docker.
 *
 *   node scripts/use-local-supabase.mjs
 *
 * Lee `npx supabase status -o env`, actualiza `DEV_CONFIG` en
 * `assets/supabase-config.js` y muestra la configuración lista para usar.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let rawStatus = '';
try {
    rawStatus = execSync('npx --yes supabase status -o env', {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe']
    });
} catch (err) {
    console.error('No se pudo obtener el estado de Supabase local.');
    console.error('Asegúrate de tener Docker abierto y ejecuta primero: npm run db:local:start');
    if (err?.stderr) console.error(err.stderr.trim());
    process.exit(1);
}

const statusEnv = Object.fromEntries(
    rawStatus
        .split(/\r?\n/)
        .filter(line => line.includes('=') && !line.trim().startsWith('#'))
        .map(line => {
            const idx = line.indexOf('=');
            const key = line.slice(0, idx).trim();
            const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
            return [key, val];
        })
);

const apiUrl = statusEnv.API_URL || 'http://127.0.0.1:54321';
const anonKey = statusEnv.PUBLISHABLE_KEY || statusEnv.ANON_KEY;

if (!anonKey) {
    console.error('No se encontró ANON_KEY ni PUBLISHABLE_KEY en `supabase status -o env`.');
    process.exit(1);
}

const localConfigPath = path.join(root, 'assets', 'supabase-dev.local.js');
const content = `// Archivo generado automáticamente por scripts/use-local-supabase.mjs (ignorado por Git).
export const DEV_CONFIG = {
    url: ${JSON.stringify(apiUrl)},
    anonKey: ${JSON.stringify(anonKey)}
};
`;

fs.writeFileSync(localConfigPath, content, 'utf8');

console.log('Entorno local sincronizado en assets/supabase-dev.local.js:');
console.log(`  API URL : ${apiUrl}`);
console.log(`  Studio  : ${statusEnv.STUDIO_URL || 'http://127.0.0.1:54323'}`);
console.log(`  Mailpit : ${statusEnv.MAILPIT_URL || statusEnv.INBUCKET_URL || 'http://127.0.0.1:54324'}`);
console.log(`  DB URL  : ${statusEnv.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'}`);
