#!/usr/bin/env node
/**
 * Genera la carpeta `_site` que se publica en GitHub Pages.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... node scripts/build-site.mjs
 *
 * - Copia solo los archivos públicos del portal (nada de supabase/, tests/,
 *   scripts/, .env, documentación interna…).
 * - Inyecta las credenciales de producción en `assets/supabase-config.js`.
 * - Sustituye las credenciales del proyecto DEV para no publicarlas.
 *
 * Si faltan las variables, el script falla: es preferible no desplegar a
 * publicar una web rota.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, '_site');

// Único contenido que debe llegar al navegador.
const PUBLIC_ENTRIES = [
    'index.html',
    'admin.html',
    'admin.js',
    'style.css',
    'assets',
    'acceso',
    'asistencia',
    'coro_infantil_ocgc',
    'ensayos_tarde',
    'registro',
    'tenores_bajos'
];

const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();

if (!supabaseUrl || !supabaseAnonKey
    || supabaseUrl.includes('PLACEHOLDER') || supabaseAnonKey.includes('PLACEHOLDER')) {
    console.error('Faltan SUPABASE_URL y SUPABASE_ANON_KEY (o siguen siendo placeholders).');
    process.exit(1);
}

for (const entry of PUBLIC_ENTRIES) {
    if (!fs.existsSync(path.join(root, entry))) {
        console.error(`Falta el archivo o carpeta obligatorio: ${entry}`);
        process.exit(1);
    }
}

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Copia recursiva propia: `fs.cpSync` se cuelga con los puntos de reanálisis
// de OneDrive en Windows, y en CI solo aporta coste. Se ignoran los enlaces
// simbólicos para no arrastrar contenido externo al sitio publicado.
function copyRecursive(from, to) {
    const stat = fs.lstatSync(from);

    if (stat.isSymbolicLink()) {
        console.warn(`Ignorado enlace simbólico: ${path.relative(root, from)}`);
        return 0;
    }
    if (stat.isDirectory()) {
        fs.mkdirSync(to, { recursive: true });
        let count = 0;
        for (const name of fs.readdirSync(from)) {
            count += copyRecursive(path.join(from, name), path.join(to, name));
        }
        return count;
    }
    if (stat.isFile()) {
        fs.copyFileSync(from, to);
        return 1;
    }
    return 0;
}

let copied = 0;
for (const entry of PUBLIC_ENTRIES) {
    copied += copyRecursive(path.join(root, entry), path.join(outDir, entry));
}
if (copied === 0) {
    console.error('No se copió ningún archivo. Revisa PUBLIC_ENTRIES.');
    process.exit(1);
}

const configPath = path.join(outDir, 'assets', 'supabase-config.js');
let config = fs.readFileSync(configPath, 'utf8');

// 1) Vaciar las credenciales de DEV antes de inyectar las de producción.
config = config
    .replace(/https:\/\/[a-z0-9]{20}\.supabase\.co/g, 'https://dev-placeholder.supabase.co')
    .replace(/sb_publishable_[A-Za-z0-9_-]{20,}/g, 'sb_publishable_DEV_PLACEHOLDER');

// 2) Inyectar las credenciales reales de producción.
config = config
    .replaceAll('SUPABASE_URL_PLACEHOLDER', supabaseUrl)
    .replaceAll('SUPABASE_ANON_KEY_PLACEHOLDER', supabaseAnonKey);

if (config.includes('PLACEHOLDER') && !config.includes('DEV_PLACEHOLDER')) {
    console.error('Quedaron placeholders sin sustituir en assets/supabase-config.js.');
    process.exit(1);
}
if (!config.includes(supabaseUrl)) {
    console.error('No se pudo inyectar la URL de producción en assets/supabase-config.js.');
    process.exit(1);
}

fs.writeFileSync(configPath, config, 'utf8');

const files = fs.readdirSync(outDir, { recursive: true });
console.log(`Sitio generado en ${path.relative(root, outDir)} (${files.length} entradas, ${copied} archivos).`);
