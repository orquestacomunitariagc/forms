export const PORTAL_TIMEZONE = "Atlantic/Canary";

const tzPartsFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: PORTAL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
});

function getZonedParts(date) {
    const map = {};
    for (const part of tzPartsFormatter.formatToParts(date)) {
        if (part.type !== "literal") map[part.type] = Number(part.value);
    }
    if (map.hour === 24) map.hour = 0;
    return map;
}

/**
 * Convierte "YYYY-MM-DDTHH:mm" (en PORTAL_TIMEZONE) a ISO UTC para `timestamptz`.
 */
export function localInputToIso(localStr) {
    const raw = String(localStr ?? "").trim();
    if (!raw) return null;

    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(raw);
    if (!match) return null;

    const [, y, m, d, hh, mm] = match.map(Number);
    const targetUtc = Date.UTC(y, m - 1, d, hh, mm, 0);
    let guessMs = targetUtc;

    for (let i = 0; i < 2; i++) {
        const parts = getZonedParts(new Date(guessMs));
        const shownUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
        guessMs += targetUtc - shownUtc;
    }

    return new Date(guessMs).toISOString();
}

/**
 * Convierte un ISO UTC (`timestamptz`) a "YYYY-MM-DDTHH:mm" en PORTAL_TIMEZONE.
 */
export function isoToLocalInput(isoStr) {
    if (!isoStr) return "";
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return "";

    const p = getZonedParts(date);
    const pad = (n) => String(n).padStart(2, "0");
    return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Formatea un ISO UTC a texto legible en PORTAL_TIMEZONE ("DD/MM/YYYY a las HH:mm").
 */
export function formatScheduleDateTime(isoStr) {
    if (!isoStr) return "";
    const date = new Date(isoStr);
    if (Number.isNaN(date.getTime())) return "";

    const p = getZonedParts(date);
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(p.day)}/${pad(p.month)}/${p.year} a las ${pad(p.hour)}:${pad(p.minute)}`;
}

/**
 * Evalúa si un formulario está abierto en el instante `now`.
 */
export function getFormScheduleState(setting = {}, now = new Date()) {
    const openAt = setting?.open_at ? new Date(setting.open_at) : null;
    const closeAt = setting?.close_at ? new Date(setting.close_at) : null;
    const updatedAt = setting?.updated_at ? new Date(setting.updated_at) : null;

    const validOpenAt = openAt && !Number.isNaN(openAt.getTime()) ? openAt : null;
    const validCloseAt = closeAt && !Number.isNaN(closeAt.getTime()) ? closeAt : null;
    const validUpdatedAt = updatedAt && !Number.isNaN(updatedAt.getTime()) ? updatedAt : null;

    if (validOpenAt && now < validOpenAt) {
        return { open: false, status: "scheduled", openAt: validOpenAt, closeAt: validCloseAt };
    }

    if (validCloseAt && now >= validCloseAt) {
        const reopenedManually = Boolean(setting?.published) && validUpdatedAt && validUpdatedAt >= validCloseAt;
        if (!reopenedManually) {
            return { open: false, status: "expired", openAt: validOpenAt, closeAt: validCloseAt };
        }
    }

    const scheduledToOpenNow = Boolean(
        validOpenAt &&
        now >= validOpenAt &&
        (!validUpdatedAt || validUpdatedAt < validOpenAt) &&
        (!validCloseAt || now < validCloseAt)
    );

    if (!setting?.published && !scheduledToOpenNow) {
        return { open: false, status: "closed_manual", openAt: validOpenAt, closeAt: validCloseAt };
    }

    return { open: true, status: "open", openAt: validOpenAt, closeAt: validCloseAt };
}
