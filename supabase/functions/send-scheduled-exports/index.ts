import nodemailer from "npm:nodemailer@6.9.16";
import ExcelJS from "npm:exceljs@4.4.0";
import { jsPDF } from "npm:jspdf@2.5.2";
import * as autoTableModule from "npm:jspdf-autotable@3.8.4";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";

const PORTAL_TIMEZONE = "Atlantic/Canary";

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-webhook-secret"
};

interface ScheduledExportJob {
    id: string;
    form_slug: string;
    table_name: string;
    form_title: string | null;
    send_at: string;
    formats: Array<"pdf" | "xlsx" | "csv">;
    to_emails: string[];
    cc_emails: string[];
    subject: string | null;
}

interface TableExportSpec {
    headers: string[];
    mapRow: (row: Record<string, unknown>) => string[];
}

function jsonResponse(payload: unknown, status = 200): Response {
    return new Response(JSON.stringify(payload), {
        status,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" }
    });
}

function escapeHtml(value: unknown): string {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatDateTime(value: unknown): string {
    if (!value) return "-";
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    return new Intl.DateTimeFormat("es-ES", {
        timeZone: PORTAL_TIMEZONE,
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).format(d).replace(",", "");
}

function formatDateOnly(value: unknown): string {
    if (!value) return "-";
    const raw = String(value);
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
    return raw;
}

function boolText(value: unknown, trueLabel = "Sí", falseLabel = "No"): string {
    if (value === null || value === undefined) return "-";
    return value ? trueLabel : falseLabel;
}

function textVal(value: unknown, fallback = "-"): string {
    if (value === null || value === undefined || value === "") return fallback;
    if (Array.isArray(value)) return value.join(", ");
    if (typeof value === "object") return JSON.stringify(value);
    return String(value);
}

const TABLE_SPECS: Record<string, TableExportSpec> = {
    respuestas_asistencia: {
        headers: [
            "Fecha",
            "Grupo",
            "Nombre y Apellidos",
            "Instrumento / Voz",
            "Conciertos",
            "Ensayos",
            "Fechas Ausencia",
            "Observaciones"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            r.grupo === "coro" ? "Coro" : r.grupo === "orquesta" ? "Orquesta" : textVal(r.grupo),
            textVal(r.full_name),
            textVal(r.instrument),
            textVal(r.concert_availability),
            textVal(r.rehearsal_commitment),
            textVal(r.absence_dates, "Ninguna"),
            textVal(r.comments, "Ninguna")
        ]
    },
    respuestas_ensayos_tarde: {
        headers: [
            "Fecha",
            "Nombre y Apellidos",
            "Instrumento",
            "Asistencia general",
            "Fechas disponibles",
            "Observaciones"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            textVal(r.full_name),
            textVal(r.instrument),
            textVal(r.general_attendance),
            textVal(r.available_dates),
            textVal(r.comments, "Ninguna")
        ]
    },
    inscripciones_coro_infantil: {
        headers: [
            "Fecha",
            "Aspirante",
            "Fecha Nacimiento",
            "Colegio / Curso",
            "Tutor/a",
            "Teléfono",
            "Email",
            "Experiencia",
            "Franja Prueba",
            "Disponibilidad",
            "Protección Datos",
            "Observaciones"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            textVal(r.child_name),
            formatDateOnly(r.birth_date),
            textVal(r.school_grade),
            textVal(r.guardian_name),
            textVal(r.phone),
            textVal(r.email),
            textVal(r.musical_experience, "Ninguna"),
            textVal(r.audition_slot),
            textVal(r.rehearsal_availability),
            boolText(r.data_protection_accepted, "Aceptada", "No"),
            textVal(r.comments, "Ninguna")
        ]
    },
    respuestas_tenores_bajos: {
        headers: [
            "Fecha",
            "Nombre y Apellidos",
            "Email",
            "Teléfono",
            "Registro vocal",
            "Experiencia previa",
            "Compromiso ensayos",
            "Justificación",
            "Observaciones",
            "Protección de datos"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            textVal(r.full_name),
            textVal(r.email),
            textVal(r.phone),
            textVal(r.voice_type),
            boolText(r.previous_choir_experience),
            boolText(r.attendance_commitment, "Sí, se compromete", "No"),
            textVal(r.attendance_justification, "No aplica"),
            textVal(r.comments, "Ninguna"),
            boolText(r.data_protection_accepted, "Aceptada", "No")
        ]
    },
    pruebas_coro: {
        headers: [
            "Fecha",
            "Nombre y Apellidos",
            "Email",
            "Teléfono",
            "Registro vocal",
            "Experiencia previa",
            "Compromiso ensayos",
            "Justificación",
            "Observaciones",
            "Protección de datos"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            textVal(r.full_name),
            textVal(r.email),
            textVal(r.phone),
            textVal(r.voice_type),
            boolText(r.previous_choir_experience),
            boolText(r.attendance_commitment, "Sí, se compromete", "No"),
            textVal(r.attendance_justification, "No aplica"),
            textVal(r.comments, "Ninguna"),
            boolText(r.data_protection_accepted, "Aceptada", "No")
        ]
    },
    respuestas_registro_coro_infantil: {
        headers: [
            "Fecha",
            "Nombre completo",
            "Fecha nacimiento",
            "Mayor de edad",
            "DNI/NIE/Pasaporte",
            "Correo electrónico",
            "Teléfono",
            "Tutor/a legal",
            "DNI Tutor/a",
            "Teléfono Tutor/a",
            "Protección de datos",
            "Uso de imagen"
        ],
        mapRow: (r) => [
            formatDateTime(r.created_at),
            textVal(r.full_name),
            formatDateOnly(r.birth_date),
            boolText(r.is_adult),
            textVal(r.dni),
            textVal(r.email),
            textVal(r.phone),
            textVal(r.guardian_name),
            textVal(r.guardian_dni),
            textVal(r.guardian_phone),
            boolText(r.data_protection_accepted, "Aceptada", "No"),
            boolText(r.image_rights_accepted, "Aceptado", "No")
        ]
    }
};

function buildTabularData(tableName: string, rows: Record<string, unknown>[]): { headers: string[]; body: string[][] } {
    const spec = TABLE_SPECS[tableName];
    if (spec) {
        return {
            headers: spec.headers,
            body: rows.map(spec.mapRow)
        };
    }

    if (rows.length === 0) {
        return { headers: [], body: [] };
    }

    const keys = Object.keys(rows[0]).filter((k) => k !== "id");
    const headers = keys.map((k) => k === "created_at" ? "Fecha" : k);
    const body = rows.map((row) =>
        keys.map((k) => {
            const val = row[k];
            if (k === "created_at" || k === "updated_at") return formatDateTime(val);
            if (typeof val === "boolean") return boolText(val);
            return textVal(val);
        })
    );
    return { headers, body };
}

function buildCsvBuffer(headers: string[], rows: string[][]): Uint8Array {
    const escapeCell = (cell: string) => `"${String(cell ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + [
        headers.map(escapeCell).join(";"),
        ...rows.map((r) => r.map(escapeCell).join(";"))
    ].join("\r\n");
    return new TextEncoder().encode(csv);
}

async function buildExcelBuffer(sheetName: string, headers: string[], rows: string[][]): Promise<Uint8Array> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet(sheetName.slice(0, 31) || "Exportación");
    sheet.views = [{ state: "frozen", ySplit: 1 }];

    const headerRow = sheet.addRow(headers);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1A1E26" } };
        cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    });

    rows.forEach((row) => {
        const added = sheet.addRow(row);
        added.eachCell((cell) => {
            cell.alignment = { vertical: "top", wrapText: true };
        });
    });

    sheet.columns.forEach((col, i) => {
        const headerLen = String(headers[i] || "").length;
        const maxRowLen = rows.reduce((max, r) => Math.max(max, String(r[i] || "").length), 0);
        col.width = Math.min(Math.max(headerLen, maxRowLen, 12) + 4, 42);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return new Uint8Array(buffer as ArrayBuffer);
}

function buildPdfBuffer(title: string, headers: string[], rows: string[][]): Uint8Array {
    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    doc.setFontSize(14);
    doc.setTextColor(26, 30, 38);
    doc.text(title, 14, 14);
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Orquesta Comunitaria de Gran Canaria · Exportado: ${formatDateTime(new Date().toISOString())} (${rows.length} registros)`, 14, 20);

    const tableOptions = {
        head: [headers],
        body: rows,
        startY: 24,
        styles: {
            fontSize: 7.5,
            cellPadding: 2,
            overflow: "linebreak",
            valign: "top"
        },
        headStyles: {
            fillColor: [26, 30, 38],
            textColor: [255, 255, 255],
            fontStyle: "bold"
        },
        alternateRowStyles: {
            fillColor: [248, 250, 252]
        },
        margin: { top: 24, left: 10, right: 10 }
    };

    const mod = autoTableModule as unknown as {
        default?: ((doc: jsPDF, opts: Record<string, unknown>) => void) | { default?: (doc: jsPDF, opts: Record<string, unknown>) => void };
        autoTable?: (doc: jsPDF, opts: Record<string, unknown>) => void;
    };
    const autoTableFn = typeof mod.default === "function"
        ? mod.default
        : typeof mod.default?.default === "function"
        ? mod.default.default
        : typeof mod.autoTable === "function"
        ? mod.autoTable
        : null;

    if (autoTableFn) {
        autoTableFn(doc, tableOptions);
    } else if (typeof (doc as unknown as { autoTable?: (opts: Record<string, unknown>) => void }).autoTable === "function") {
        (doc as unknown as { autoTable: (opts: Record<string, unknown>) => void }).autoTable(tableOptions);
    } else {
        throw new Error("No se pudo inicializar jspdf-autotable en Edge Runtime");
    }

    return new Uint8Array(doc.output("arraybuffer") as ArrayBuffer);
}

function createSmtpTransport() {
    const host = (Deno.env.get("SMTP_HOST") || "").trim();
    const port = Number(Deno.env.get("SMTP_PORT") || "465");
    const secureEnv = (Deno.env.get("SMTP_SECURE") || "").trim().toLowerCase();
    const secure = secureEnv ? secureEnv === "true" : port === 465;
    const user = (Deno.env.get("SMTP_USER") || "").trim();
    const pass = Deno.env.get("SMTP_PASS") || "";

    if (!host) {
        throw new Error("Missing SMTP_HOST");
    }

    const transportConfig: Record<string, unknown> = {
        host,
        port,
        secure
    };

    if (user) {
        transportConfig.auth = { user, pass };
    }

    return nodemailer.createTransport(transportConfig);
}

function fileStamp(): string {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: PORTAL_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).formatToParts(new Date());
    const map: Record<string, string> = {};
    for (const p of parts) {
        if (p.type !== "literal") map[p.type] = p.value;
    }
    return `${map.year}-${map.month}-${map.day}_${map.hour}${map.minute}`;
}

async function authorizeRequest(req: Request, serviceClient: ReturnType<typeof createClient>): Promise<boolean> {
    const expectedSecret = Deno.env.get("WEBHOOK_SECRET") || "";
    const providedSecret = req.headers.get("x-webhook-secret") || "";
    if (expectedSecret && providedSecret === expectedSecret) {
        return true;
    }

    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) return false;

    const { data: userData, error: userErr } = await serviceClient.auth.getUser(token);
    if (userErr || !userData?.user) return false;

    const { data: adminRow } = await serviceClient
        .from("admin_users")
        .select("user_id")
        .eq("user_id", userData.user.id)
        .maybeSingle();

    return Boolean(adminRow);
}

Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", { headers: CORS_HEADERS });
    }
    if (req.method !== "POST") {
        return jsonResponse({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!supabaseUrl || !serviceRoleKey) {
        return jsonResponse({ error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" }, 500);
    }

    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
    });

    const authorized = await authorizeRequest(req, serviceClient);
    if (!authorized) {
        return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let jobId: string | null = null;
    try {
        const body = await req.json();
        if (body && typeof body.jobId === "string" && body.jobId.trim()) {
            jobId = body.jobId.trim();
        }
    } catch {
        // Cuerpo vacío permitido (invocación de cron)
    }

    const { data: jobs, error: claimErr } = await serviceClient.rpc("reclamar_exportaciones_pendientes", {
        p_id: jobId
    });

    if (claimErr) {
        console.error("[send-scheduled-exports] Error reclamando tareas:", claimErr);
        return jsonResponse({ error: claimErr.message }, 500);
    }

    const pendingJobs = (jobs || []) as ScheduledExportJob[];
    if (pendingJobs.length === 0) {
        return jsonResponse({ processed: 0, results: [] });
    }

    const fromEmail = (Deno.env.get("SMTP_FROM_EMAIL") || Deno.env.get("SMTP_USER") || "no-reply@ocgc.local").trim();
    const fromName = (Deno.env.get("SMTP_FROM_NAME") || "Orquesta y Coro de Gran Canaria").trim();
    const transporter = createSmtpTransport();
    const results: Array<{ id: string; status: string; rowCount?: number; error?: string }> = [];

    for (const job of pendingJobs) {
        try {
            const { data: rowsData, error: rowsErr } = await serviceClient
                .from(job.table_name)
                .select("*")
                .order("created_at", { ascending: false });

            if (rowsErr) {
                throw new Error(`Error leyendo ${job.table_name}: ${rowsErr.message}`);
            }

            const rows = (rowsData || []) as Record<string, unknown>[];
            const displayTitle = job.form_title || job.form_slug;
            const stamp = fileStamp();
            const subject = (job.subject || "").trim() || `Exportación ${displayTitle} (${formatDateTime(new Date().toISOString())})`;

            // Los archivos se generan exclusivamente en memoria y se descartan al finalizar el envío.
            const attachments: Array<{ filename: string; content: Uint8Array; contentType: string }> = [];

            if (rows.length > 0) {
                const { headers, body } = buildTabularData(job.table_name, rows);

                for (const fmt of job.formats) {
                    if (fmt === "csv") {
                        attachments.push({
                            filename: `${job.form_slug}_${stamp}.csv`,
                            content: buildCsvBuffer(headers, body),
                            contentType: "text/csv; charset=utf-8"
                        });
                    } else if (fmt === "xlsx") {
                        attachments.push({
                            filename: `${job.form_slug}_${stamp}.xlsx`,
                            content: await buildExcelBuffer(displayTitle, headers, body),
                            contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                        });
                    } else if (fmt === "pdf") {
                        attachments.push({
                            filename: `${job.form_slug}_${stamp}.pdf`,
                            content: buildPdfBuffer(displayTitle, headers, body),
                            contentType: "application/pdf"
                        });
                    }
                }
            }

            const summaryHtml = rows.length === 0
                ? `<p style="margin:0 0 12px; font-size:15px; line-height:1.6; color:#334155;">No se han registrado respuestas en <strong>${escapeHtml(displayTitle)}</strong> (tabla <code>${escapeHtml(job.table_name)}</code>) hasta la fecha programada (${escapeHtml(formatDateTime(job.send_at))}).</p><p style="margin:0; font-size:14px; color:#64748b;">Por este motivo no se adjuntan archivos de exportación.</p>`
                : `<p style="margin:0 0 12px; font-size:15px; line-height:1.6; color:#334155;">Adjunto encontrarás la exportación automática de <strong>${escapeHtml(displayTitle)}</strong> (tabla <code>${escapeHtml(job.table_name)}</code>).</p><p style="margin:0; font-size:14px; color:#475569;">Registros incluidos: <strong>${rows.length}</strong><br>Formatos adjuntos: <strong>${escapeHtml(job.formats.map((f) => f.toUpperCase()).join(", "))}</strong></p>`;

            const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"></head>
<body style="margin:0; padding:0; background:#f8fafc; font-family: Arial, Helvetica, sans-serif; color:#1e293b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding: 24px 12px;">
        <tr>
            <td align="center">
                <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px; width:100%; background:#ffffff; border-radius:10px; border:1px solid #e2e8f0; overflow:hidden;">
                    <tr>
                        <td style="background:#1a1e26; color:#ffffff; padding:20px 24px;">
                            <div style="font-size:12px; letter-spacing:1px; text-transform:uppercase; color:#c9a765; font-weight:700;">Orquesta y Coro de Gran Canaria</div>
                            <h1 style="margin:6px 0 0; font-size:20px; font-weight:700; color:#ffffff;">Exportación programada</h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px;">
                            ${summaryHtml}
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`.trim();

            const text = rows.length === 0
                ? `Exportación programada: ${displayTitle} (${job.table_name}).\n0 registros registrados hasta ${formatDateTime(job.send_at)}.`
                : `Exportación programada: ${displayTitle} (${job.table_name}).\nRegistros incluidos: ${rows.length}.\nFormatos adjuntos: ${job.formats.map((f) => f.toUpperCase()).join(", ")}.`;

            await transporter.sendMail({
                from: `"${fromName}" <${fromEmail}>`,
                to: job.to_emails.join(", "),
                cc: job.cc_emails && job.cc_emails.length > 0 ? job.cc_emails.join(", ") : undefined,
                replyTo: fromEmail,
                subject,
                text,
                html,
                attachments
            });

            // Liberar referencias en memoria explícitamente tras el envío
            attachments.length = 0;

            await serviceClient
                .from("scheduled_exports")
                .update({
                    status: "sent",
                    sent_at: new Date().toISOString(),
                    row_count: rows.length,
                    last_error: null,
                    updated_at: new Date().toISOString()
                })
                .eq("id", job.id);

            results.push({ id: job.id, status: "sent", rowCount: rows.length });
        } catch (jobErr) {
            const errMsg = jobErr instanceof Error ? jobErr.message : String(jobErr);
            console.error(`[send-scheduled-exports] Error en job ${job.id}:`, jobErr);

            await serviceClient
                .from("scheduled_exports")
                .update({
                    status: "failed",
                    last_error: errMsg.slice(0, 500),
                    updated_at: new Date().toISOString()
                })
                .eq("id", job.id);

            results.push({ id: job.id, status: "failed", error: errMsg });
        }
    }

    return jsonResponse({ processed: results.length, results });
});
