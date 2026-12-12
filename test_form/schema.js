import { PIECE_TYPES } from "../assets/form-builder/index.js";

export const MI_FORMULARIO_TEST_SCHEMA = {
    slug: "test_form",
    table: "respuestas_test_form",
    thankYouUrl: "thank-you.html",
    pieces: [
        // 1. Cabecera
        {
            type: PIECE_TYPES.HEADER,
            title: "Convocatoria de Prueba – OCGC",
            description: "Ejemplo que incluye todas las piezas disponibles en el motor.",
            infoList: [
                { label: "Lugar", value: "IES La Isleta, C/ Juan Rejón 85" },
                { label: "Horario", value: "Sábados por la mañana" }
            ]
        },

        // 2. Caja informativa, horario y documento PDF
        {
            type: PIECE_TYPES.SECTION,
            title: "1. Información previa y documento",
            children: [
                {
                    type: PIECE_TYPES.INFO_BOX,
                    title: "Aviso importante",
                    items: ["Lee la planificación antes de continuar."]
                },
                {
                    type: PIECE_TYPES.SCHEDULE_BOX,
                    variant: "schedule",
                    title: "Horario previsto de ensayos:",
                    items: [
                        { day: "Martes", time: "de 18:00 a 22:00" },
                        { day: "Sábados", time: "de 10:00 a 14:00" }
                    ]
                },
                {
                    type: PIECE_TYPES.PDF_ACKNOWLEDGEMENT,
                    name: "pdfRead",
                    column: "pdf_read",
                    label: "Lectura de planificación",
                    promptText: "Consulta aquí la",
                    buttonLabel: "Planificación del programa (PDF)",
                    pdfUrl: "../assets/planificacion_orquesta.pdf",
                    checkboxLabel: "He leído detenidamente la planificación",
                    requireOpenFirst: true,
                    required: true
                }
            ]
        },

        // 3. Datos personales (se muestra al marcar pdfRead)
        {
            type: PIECE_TYPES.SECTION,
            title: "2. Datos personales",
            showIf: { field: "pdfRead", truthy: true },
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
                    required: true
                },
                {
                    type: PIECE_TYPES.TEL,
                    name: "phone",
                    column: "phone",
                    label: "Teléfono de contacto",
                    placeholder: "Ej. 600 000 000",
                    clarification: "Preferiblemente con WhatsApp.",
                    minDigits: 9,
                    required: true
                },
                {
                    type: PIECE_TYPES.DATE,
                    name: "birthDate",
                    column: "birth_date",
                    label: "Fecha de nacimiento",
                    maxToday: true,
                    linkedAgeField: "age",
                    referenceDate: new Date(2026, 11, 10),
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "select",
                    name: "age",
                    column: "age",
                    valueType: "number",
                    label: "Edad",
                    placeholder: "Selecciona la edad",
                    options: Array.from({ length: 85 }, (_, i) => String(i + 6)),
                    required: false
                }
            ]
        },

        // 4. Selecciones y piezas de dominio OCGC
        {
            type: PIECE_TYPES.SECTION,
            title: "3. Disponibilidad y perfil musical",
            showIf: { field: "pdfRead", truthy: true },
            children: [
                {
                    type: PIECE_TYPES.GROUP_SELECTOR,
                    name: "groupName",
                    column: "group_name",
                    label: "Agrupación",
                    options: [
                        { value: "orquesta", label: "Orquesta" },
                        { value: "coro", label: "Coro" }
                    ],
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-inline",
                    name: "voiceType",
                    column: "voice_type",
                    label: "Registro / cuerda",
                    options: ["Tenor", "Bajo", "Violín", "No lo sé"],
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "previousExperience",
                    column: "previous_experience",
                    label: "¿Tienes experiencia previa?",
                    yesLabel: "Sí",
                    noLabel: "No",
                    required: true
                },
                {
                    type: PIECE_TYPES.MULTIPLE_CHOICE,
                    name: "sections",
                    column: "sections",
                    label: "Instrumentos o secciones de interés",
                    options: ["Cuerda", "Viento", "Percusión", "Coro", "Ninguna"],
                    exclusiveOption: "Ninguna",
                    minSelected: 1,
                    required: true
                },
                {
                    type: PIECE_TYPES.REHEARSAL_DATES_CHOICE,
                    layout: "radio-stacked",
                    name: "rehearsalDates",
                    column: "rehearsal_dates",
                    label: "Disponibilidad para ensayos extraordinarios",
                    dates: [
                        { date: "12/12/2026", label: "Sábado 12 de diciembre" },
                        { date: "09/01/2027", label: "Sábado 9 de enero" }
                    ],
                    allowAllOption: true,
                    allowNoneOption: true,
                    required: true
                },
                {
                    type: PIECE_TYPES.ABSENCE_CALENDAR,
                    name: "absenceDates",
                    column: "absence_dates",
                    label: "Días en los que NO podrías asistir",
                    allowedDates: ["12/12/2026", "19/12/2026", "09/01/2027"],
                    showIf: { field: "previousExperience", equals: "no" },
                    requiredIf: { field: "previousExperience", equals: "no" }
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "comments",
                    column: "comments",
                    label: "Observaciones (opcional)",
                    rows: 3,
                    maxLength: 500,
                    placeholder: "Cualquier detalle adicional"
                }
            ]
        },

        // 5. Consentimiento y pie de envío
        {
            type: PIECE_TYPES.SECTION,
            title: "4. Protección de datos",
            children: [
                {
                    type: PIECE_TYPES.CONSENT_CHECKBOX,
                    name: "dataProtection",
                    column: "data_protection_accepted",
                    label: "Consentimiento",
                    text: "Acepto el tratamiento de mis datos conforme al RGPD.",
                    required: true
                }
            ]
        },
        {
            type: PIECE_TYPES.SUBMIT_FOOTER,
            submitLabel: "Enviar solicitud",
            submittingLabel: "Enviando…"
        }
    ]
};

export const MI_FORMULARIO_TEST_THANK_YOU = {
    title: "¡Respuesta recibida!",
    message: "Muchas gracias por completar el formulario de prueba. Hemos registrado correctamente tus datos.",
    nextStep: {
        label: "Próximo paso",
        text: "Nos pondremos en contacto contigo si es necesario confirmar algún detalle."
    },
    footnote: "Ya puedes cerrar esta pestaña."
};
