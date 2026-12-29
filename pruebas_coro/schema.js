import { PIECE_TYPES } from "../assets/form-builder/index.js";

export const PRUEBAS_CORO_SCHEMA = {
    slug: "pruebas_coro",
    table: "pruebas_coro",
    thankYouUrl: "thank-you.html",
    transformPayload(payload) {
        return {
            ...payload,
            email: typeof payload.email === "string"
                ? payload.email.trim().toLowerCase()
                : payload.email
        };
    },
    pieces: [
        // Cabecera
        {
            type: PIECE_TYPES.HEADER,
            title: "Inscripción Pruebas de Acceso",
            infoList: [
                { label: "Audiciones", value: "viernes 8 de enero, de 17:00 a 19:00" },
                { label: "Lugar", value: "IES La Isleta. C/ Juan Rejón 85" }
            ]
        },

        // Bloque 1: Datos de contacto
        {
            type: PIECE_TYPES.SECTION,
            title: "1. Datos de contacto",
            children: [
                {
                    type: PIECE_TYPES.SHORT_TEXT,
                    name: "fullName",
                    column: "full_name",
                    label: "Nombre y apellidos",
                    placeholder: "Nombre y apellidos",
                    autocomplete: "name",
                    required: true
                },
                {
                    type: PIECE_TYPES.EMAIL,
                    name: "email",
                    column: "email",
                    label: "Correo electrónico",
                    placeholder: "nombre@correo.com",
                    autocomplete: "email",
                    required: true
                },
                {
                    type: PIECE_TYPES.TEL,
                    name: "phone",
                    column: "phone",
                    label: "Teléfono de contacto",
                    placeholder: "Ej. 600 000 000",
                    autocomplete: "tel",
                    clarification: "Preferiblemente un número con WhatsApp.",
                    minDigits: 9,
                    required: true
                }
            ]
        },

        // Bloque 2: Tipo de voz y experiencia
        {
            type: PIECE_TYPES.SECTION,
            title: "2. Tipo de voz y experiencia",
            children: [
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-inline",
                    name: "voiceType",
                    column: "voice_type",
                    label: "¿Cuál es tu registro?",
                    options: ["Alto", "Soprano", "Tenor", "Bajo", "No lo sé"],
                    clarification: "Si no estás seguro, selecciona «No lo sé»: lo comprobaremos juntos durante la audición.",
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "choirExperience",
                    column: "previous_choir_experience",
                    label: "¿Tienes experiencia previa en otras formaciones corales?",
                    yesLabel: "Sí",
                    noLabel: "No",
                    required: true
                }
            ]
        },

        // Bloque 3: Disponibilidad para los ensayos
        {
            type: PIECE_TYPES.SECTION,
            title: "3. Disponibilidad para los ensayos",
            children: [
                {
                    type: PIECE_TYPES.SCHEDULE_BOX,
                    variant: "schedule",
                    title: "Los ensayos de este proyecto serán:",
                    items: [
                        { day: "Martes", time: "de 18:00 a 22:00" },
                        { day: "Sábados", time: "por la mañana, un mes antes del concierto, con la orquesta" }
                    ]
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    layout: "radio-stacked",
                    name: "attendanceCommitment",
                    column: "attendance_commitment",
                    label: "¿Te comprometes a asistir regularmente a los ensayos?",
                    yesLabel: "Sí, me comprometo a asistir con regularidad",
                    noLabel: "No puedo comprometerme a asistir con regularidad",
                    required: true
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "justification",
                    column: "attendance_justification",
                    label: "Cuéntanos por qué no puedes comprometerte",
                    rows: 3,
                    maxLength: 500,
                    placeholder: "Por ejemplo: trabajo a turnos, solo podría acudir los sábados…",
                    clarification: "Nos ayuda a valorar tu caso. Aun así, puedes enviar tu solicitud.",
                    showIf: { field: "attendanceCommitment", equals: "no" },
                    requiredIf: { field: "attendanceCommitment", equals: "no" }
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "comments",
                    column: "comments",
                    label: "Observaciones (opcional)",
                    rows: 3,
                    placeholder: "Cualquier detalle que debamos saber",
                    required: false
                }
            ]
        },

        // Bloque 4: Protección de datos
        {
            type: PIECE_TYPES.SECTION,
            title: "4. Protección de datos",
            children: [
                {
                    type: PIECE_TYPES.CONSENT_CHECKBOX,
                    name: "dataProtection",
                    column: "data_protection_accepted",
                    label: "Consentimiento",
                    text: "Acepto que los datos facilitados sean tratados únicamente para la gestión de las audiciones y la comunicación relacionada con este proyecto musical, conforme al RGPD.",
                    required: true
                }
            ]
        },

        {
            type: PIECE_TYPES.SUBMIT_FOOTER,
            submitLabel: "Enviar inscripción",
            submittingLabel: "Enviando…"
        }
    ]
};

export const PRUEBAS_CORO_THANK_YOU = {
    title: "¡Respuesta recibida!",
    message:
        "Muchas gracias por tu interés en las pruebas de acceso al Coro de la Orquesta y Coro de Gran Canaria. Hemos registrado correctamente tus datos y tu respuesta.",
    nextStep: {
        label: "Próximo paso",
        text: "Nos pondremos en contacto contigo por teléfono o correo electrónico para confirmar la asistencia a la audición."
    },
    footnote: "Ya puedes cerrar esta pestaña."
};
