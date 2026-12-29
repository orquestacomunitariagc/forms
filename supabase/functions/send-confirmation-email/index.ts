import nodemailer from "npm:nodemailer@6.9.16";

interface WebhookPayload {
    type?: string;
    table?: string;
    schema?: string;
    record?: Record<string, unknown>;
}

function escapeHtml(value: unknown): string {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function boolLabel(value: unknown): string {
    return value ? "Sí" : "No";
}

function formatBirthDate(value: unknown): string {
    if (!value) return "-";
    const parts = String(value).split("-");
    if (parts.length !== 3) return String(value);
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function isValidEmail(value: unknown): value is string {
    return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function buildRowsHtml(rows: Array<[string, string]>): string {
    return rows
        .map(
            ([label, value]) => `
            <tr>
                <td style="padding: 8px 12px; border-bottom: 1px solid #eef2f6; color: #475569; font-weight: 600; width: 42%; vertical-align: top;">${escapeHtml(label)}</td>
                <td style="padding: 8px 12px; border-bottom: 1px solid #eef2f6; color: #1e293b; vertical-align: top;">${escapeHtml(value || "-")}</td>
            </tr>`
        )
        .join("");
}

function buildEmailLayout(title: string, intro: string, rows: Array<[string, string]>, footnote: string): { html: string; text: string } {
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
                            <h1 style="margin:6px 0 0; font-size:20px; font-weight:700; color:#ffffff;">${escapeHtml(title)}</h1>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:24px;">
                            <p style="margin:0 0 18px; font-size:15px; line-height:1.6; color:#334155;">${escapeHtml(intro)}</p>
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; border:1px solid #e2e8f0; border-radius:8px; font-size:14px;">
                                ${buildRowsHtml(rows)}
                            </table>
                            <p style="margin:20px 0 0; font-size:13px; line-height:1.5; color:#64748b;">${escapeHtml(footnote)}</p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`.trim();

    const text = [
        "Orquesta Comunitaria de Gran Canaria (OCGC)",
        title,
        "",
        intro,
        "",
        ...rows.map(([label, value]) => `- ${label}: ${value || "-"}`),
        "",
        footnote
    ].join("\n");

    return { html, text };
}

function buildTenoresBajosEmail(record: Record<string, unknown>) {
    const to = isValidEmail(record.email) ? record.email.trim() : null;
    if (!to) return null;

    const rows: Array<[string, string]> = [
        ["Nombre y apellidos", String(record.full_name ?? "")],
        ["Correo electrónico", to],
        ["Teléfono", String(record.phone ?? "")],
        ["Registro vocal", String(record.voice_type ?? "")],
        ["Experiencia previa en coro", boolLabel(record.previous_choir_experience)],
        ["Compromiso de asistencia", record.attendance_commitment ? "Sí, me comprometo a asistir con regularidad" : "No puedo comprometerme con regularidad"],
        ...(record.attendance_commitment
            ? []
            : [["Justificación", String(record.attendance_justification ?? "")]] as Array<[string, string]>),
        ["Observaciones", String(record.comments || "Ninguna")]
    ];

    const { html, text } = buildEmailLayout(
        "Confirmación de inscripción · Tenores y Bajos",
        `Hola ${String(record.full_name || "")}, hemos registrado correctamente tu solicitud para la convocatoria de tenores y bajos. Aquí tienes una copia de tus respuestas:`,
        rows,
        "Nos pondremos en contacto contigo por teléfono o correo electrónico para confirmar los detalles de la audición."
    );

    return {
        to,
        cc: undefined as string | undefined,
        subject: "OCGC · Confirmación de inscripción (Tenores y Bajos)",
        html,
        text
    };
}

function buildCoroInfantilEmail(record: Record<string, unknown>) {
    const to = isValidEmail(record.guardian_email) ? record.guardian_email.trim() : null;
    if (!to) return null;

    const cc =
        isValidEmail(record.guardian2_email) && record.guardian2_email.trim().toLowerCase() !== to.toLowerCase()
            ? record.guardian2_email.trim()
            : undefined;

    const rows: Array<[string, string]> = [
        ["Adulto responsable 1", String(record.guardian_name ?? "")],
        ["Parentesco", String(record.guardian_relationship ?? "")],
        ["Teléfono de contacto", String(record.guardian_phone ?? "")],
        ["Correo electrónico", to],
        ...(record.guardian2_name
            ? ([
                  ["Adulto responsable 2", String(record.guardian2_name ?? "")],
                  ["Parentesco (adulto 2)", String(record.guardian2_relationship ?? "")],
                  ["Teléfono (adulto 2)", String(record.guardian2_phone ?? "")],
                  ["Correo (adulto 2)", String(record.guardian2_email ?? "")]
              ] as Array<[string, string]>)
            : []),
        ["Teléfono de emergencia", String(record.emergency_phone || "No indicado")],
        ["Aspirante", String(record.child_name ?? "")],
        ["Fecha de nacimiento", formatBirthDate(record.birth_date)],
        ["Edad", `${String(record.child_age ?? "-")} años`],
        ["Experiencia previa en coro", boolLabel(record.choir_experience)],
        ["Estudios musicales", String(record.musical_background || "Sin especificar")],
        ["Alergias / condiciones médicas", String(record.medical_notes || "Ninguna indicada")],
        ["Franja de audición", String(record.audition_slot ?? "")],
        ["Disponibilidad de ensayos", String(record.rehearsal_availability ?? "")]
    ];

    const { html, text } = buildEmailLayout(
        "Confirmación de inscripción · Coro Infantil OCGC",
        `Hemos registrado correctamente la inscripción de ${String(record.child_name || "tu hijo/a")} para las pruebas de acceso del Coro Infantil. Aquí tienes una copia de los datos enviados:`,
        rows,
        "Nos pondremos en contacto contigo por teléfono o correo electrónico para confirmar la franja horaria de la audición."
    );

    return {
        to,
        cc,
        subject: "OCGC · Confirmación de inscripción (Coro Infantil)",
        html,
        text
    };
}

function buildRegistroCoroInfantilEmail(record: Record<string, unknown>) {
    const to = isValidEmail(record.guardian_email) ? record.guardian_email.trim() : null;
    if (!to) return null;

    const cc =
        isValidEmail(record.guardian2_email) && record.guardian2_email.trim().toLowerCase() !== to.toLowerCase()
            ? record.guardian2_email.trim()
            : undefined;

    const rows: Array<[string, string]> = [
        ["Adulto responsable 1", String(record.guardian_name ?? "")],
        ["DNI / NIE (adulto 1)", String(record.guardian_dni ?? "")],
        ["Parentesco", String(record.guardian_relationship ?? "")],
        ["Teléfono de contacto", String(record.guardian_phone ?? "")],
        ["Correo electrónico", to],
        ...(record.guardian2_name
            ? ([
                  ["Adulto responsable 2", String(record.guardian2_name ?? "")],
                  ["DNI / NIE (adulto 2)", String(record.guardian2_dni ?? "")],
                  ["Parentesco (adulto 2)", String(record.guardian2_relationship ?? "")],
                  ["Teléfono (adulto 2)", String(record.guardian2_phone ?? "")],
                  ["Correo (adulto 2)", String(record.guardian2_email ?? "")]
              ] as Array<[string, string]>)
            : []),
        ["Teléfono de emergencia", String(record.emergency_phone || "No indicado")],
        ["Nombre del/de la menor", String(record.child_name ?? "")],
        ...(record.child_dni
            ? ([["DNI / NIE del/de la menor", String(record.child_dni)]] as Array<[string, string]>)
            : []),
        ["Fecha de nacimiento", formatBirthDate(record.birth_date)],
        ["¿Proviene de algún coro?", boolLabel(record.choir_experience)],
        ...(record.choir_experience
            ? ([["Coros en los que ha participado", String(record.choirs_participated || "-")]] as Array<[string, string]>)
            : []),
        ["¿Estudia en algún centro de enseñanza musical?", boolLabel(record.music_school_student)],
        ...(record.music_school_student
            ? ([["Centros de enseñanza musical", String(record.music_schools || "-")]] as Array<[string, string]>)
            : []),
        ["Alergias / condiciones médicas", String(record.medical_notes || "Ninguna indicada")],
        ["Otras observaciones", String(record.other_observations || "Ninguna")]
    ];

    const { html, text } = buildEmailLayout(
        "Confirmación de registro · Coro Infantil OCGC",
        `Hemos registrado correctamente los datos de ${String(record.child_name || "tu hijo/a")} en el Coro Infantil de la OCGC. Aquí tienes una copia de tus respuestas:`,
        rows,
        "Nos pondremos en contacto contigo por teléfono o correo electrónico con la información para el inicio de los ensayos."
    );

    return {
        to,
        cc,
        subject: "OCGC · Confirmación de registro (Coro Infantil)",
        html,
        text
    };
}

function buildPruebasCoroEmail(record: Record<string, unknown>) {
    const to = isValidEmail(record.email) ? record.email.trim() : null;
    if (!to) return null;

    const rows: Array<[string, string]> = [
        ["Nombre y apellidos", String(record.full_name ?? "")],
        ["Correo electrónico", to],
        ["Teléfono", String(record.phone ?? "")],
        ["Registro vocal", String(record.voice_type ?? "")],
        ["Experiencia previa en coro", boolLabel(record.previous_choir_experience)],
        [
            "Compromiso de asistencia",
            record.attendance_commitment
                ? "Sí, me comprometo a asistir con regularidad"
                : "No puedo comprometerme a asistir con regularidad"
        ],
        ...(record.attendance_commitment
            ? []
            : [["Justificación", String(record.attendance_justification ?? "")]] as Array<[string, string]>),
        ["Observaciones", String(record.comments || "Ninguna")]
    ];

    const { html, text } = buildEmailLayout(
        "Confirmación de inscripción · Pruebas de Coro",
        `Hola ${String(record.full_name || "")}, hemos registrado correctamente tu solicitud para las pruebas de acceso al Coro de la OCGC. Aquí tienes una copia de tus respuestas:`,
        rows,
        "Nos pondremos en contacto contigo por teléfono o correo electrónico para confirmar la asistencia a la audición."
    );

    return {
        to,
        cc: undefined as string | undefined,
        subject: "OCGC · Confirmación de inscripción (Pruebas de Coro)",
        html,
        text
    };
}

function createSmtpTransport() {
    const host = (Deno.env.get("SMTP_HOST") || "inbucket").trim();
    const port = Number(Deno.env.get("SMTP_PORT") || "1025");
    const secure = (Deno.env.get("SMTP_SECURE") || (port === 465 ? "true" : "false")).toLowerCase() === "true";
    const user = (Deno.env.get("SMTP_USER") || "").trim();
    const pass = Deno.env.get("SMTP_PASS") || "";

    return nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user && pass ? { auth: { user, pass } } : {})
    });
}

Deno.serve(async (req: Request) => {
    if (req.method !== "POST") {
        return new Response(JSON.stringify({ error: "Method not allowed" }), {
            status: 405,
            headers: { "Content-Type": "application/json" }
        });
    }

    const expectedSecret = (Deno.env.get("WEBHOOK_SECRET") || "").trim();
    if (expectedSecret) {
        const providedSecret = (req.headers.get("x-webhook-secret") || "").trim();
        if (providedSecret !== expectedSecret) {
            return new Response(JSON.stringify({ error: "Unauthorized" }), {
                status: 401,
                headers: { "Content-Type": "application/json" }
            });
        }
    }

    let payload: WebhookPayload;
    try {
        payload = await req.json();
    } catch {
        return new Response(JSON.stringify({ error: "Invalid JSON payload" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    if (payload.type && payload.type !== "INSERT") {
        return new Response(JSON.stringify({ skipped: true, reason: "Not an INSERT event" }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    }

    const record = payload.record;
    if (!record || typeof record !== "object") {
        return new Response(JSON.stringify({ error: "Missing record" }), {
            status: 400,
            headers: { "Content-Type": "application/json" }
        });
    }

    let emailData = null;
    if (payload.table === "respuestas_tenores_bajos") {
        emailData = buildTenoresBajosEmail(record);
    } else if (payload.table === "inscripciones_coro_infantil") {
        emailData = buildCoroInfantilEmail(record);
    } else if (payload.table === "respuestas_registro_coro_infantil") {
        emailData = buildRegistroCoroInfantilEmail(record);
    } else if (payload.table === "pruebas_coro") {
        emailData = buildPruebasCoroEmail(record);
    } else {
        return new Response(JSON.stringify({ skipped: true, reason: `Unsupported table: ${payload.table}` }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    }

    if (!emailData) {
        return new Response(JSON.stringify({ skipped: true, reason: "No valid recipient email" }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    }

    const fromEmail = (Deno.env.get("SMTP_FROM_EMAIL") || Deno.env.get("SMTP_USER") || "no-reply@ocgc.local").trim();
    const fromName = (Deno.env.get("SMTP_FROM_NAME") || "Orquesta y Coro de Gran Canaria").trim();
    const adminCopy = (Deno.env.get("ADMIN_COPY_EMAIL") || "").trim();

    try {
        const transporter = createSmtpTransport();
        const info = await transporter.sendMail({
            from: `"${fromName}" <${fromEmail}>`,
            to: emailData.to,
            cc: emailData.cc,
            bcc: isValidEmail(adminCopy) ? adminCopy : undefined,
            replyTo: fromEmail,
            subject: emailData.subject,
            text: emailData.text,
            html: emailData.html
        });

        return new Response(JSON.stringify({ sent: true, messageId: info.messageId }), {
            status: 200,
            headers: { "Content-Type": "application/json" }
        });
    } catch (error) {
        console.error("[send-confirmation-email] Error enviando correo:", error);
        return new Response(JSON.stringify({ error: "SMTP send failed" }), {
            status: 500,
            headers: { "Content-Type": "application/json" }
        });
    }
});
