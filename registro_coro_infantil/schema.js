import { PIECE_TYPES } from "../assets/form-builder/index.js";

export const REGISTRO_CORO_INFANTIL_SCHEMA = {
    slug: "registro_coro_infantil",
    table: "respuestas_registro_coro_infantil",
    thankYouUrl: "thank-you.html",
    pieces: [
        // Cabecera
        {
            type: PIECE_TYPES.HEADER,
            title: "Registro Coro Infantil OCGC",
            description: "Formulario de registro para los niños/as y jóvenes (de 6 a 16 años) admitidos en el Coro Infantil",
        },

        // Bloque 1: Composición familiar
        {
            type: PIECE_TYPES.SECTION,
            title: "1. Composición familiar",
            children: [
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-stacked",
                    name: "familyType",
                    persist: false,
                    label: "¿Cómo está compuesta la familia del/de la menor?",
                    options: [
                        {
                            value: "monoparental",
                            label: "Familia monoparental: un solo progenitor o tutor/a legal"
                        },
                        {
                            value: "dos_progenitores",
                            label: "El/la menor cuenta con dos progenitores o tutores/as legales"
                        }
                    ],
                    clarification:
                        "Si el/la menor cuenta con dos progenitores o tutores/as legales, se solicitarán los datos de contacto de ambos.",
                    required: true
                }
            ]
        },

        // Bloque 2: Progenitor/a o tutor/a legal 1
        {
            type: PIECE_TYPES.SECTION,
            title: "2. Datos de los progenitores o tutores/as legales",
            description: "Progenitor/a o tutor/a legal 1",
            children: [
                {
                    type: PIECE_TYPES.SHORT_TEXT,
                    name: "guardianName",
                    column: "guardian_name",
                    label: "Nombre y apellidos del adulto responsable",
                    placeholder: "Nombre y apellidos",
                    autocomplete: "name",
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-inline",
                    name: "guardianRelationship",
                    column: "guardian_relationship",
                    label: "Parentesco con el/la menor",
                    options: [
                        "Padre",
                        "Madre",
                        "Tutor/a legal",
                        "Abuelo/a u otro familiar autorizado"
                    ],
                    required: true
                },
                {
                    type: PIECE_TYPES.DNI,
                    name: "guardianDni",
                    column: "guardian_dni",
                    label: "DNI / NIE",
                    required: true
                },
                {
                    type: PIECE_TYPES.TEL,
                    name: "guardianPhone",
                    column: "guardian_phone",
                    label: "Teléfono de contacto (preferiblemente con WhatsApp)",
                    placeholder: "Ej. 600 000 000",
                    autocomplete: "tel",
                    clarification: "Indique un número con WhatsApp si es posible.",
                    minDigits: 9,
                    required: true
                },
                {
                    type: PIECE_TYPES.EMAIL,
                    name: "guardianEmail",
                    column: "guardian_email",
                    label: "Correo electrónico",
                    placeholder: "nombre@correo.com",
                    autocomplete: "email",
                    required: true
                }
            ]
        },

        // Bloque 2b: Segundo progenitor/a o tutor/a legal (condicional)
        {
            type: PIECE_TYPES.SECTION,
            description: "Progenitor/a o tutor/a legal 2",
            showIf: { field: "familyType", equals: "dos_progenitores" },
            children: [
                {
                    type: PIECE_TYPES.SHORT_TEXT,
                    name: "guardian2Name",
                    column: "guardian2_name",
                    label: "Nombre y apellidos del segundo adulto responsable",
                    placeholder: "Nombre y apellidos",
                    autocomplete: "off",
                    required: true
                },
                {
                    type: PIECE_TYPES.SINGLE_CHOICE,
                    layout: "radio-inline",
                    name: "guardian2Relationship",
                    column: "guardian2_relationship",
                    label: "Parentesco con el/la menor",
                    options: [
                        "Padre",
                        "Madre",
                        "Tutor/a legal",
                        "Abuelo/a u otro familiar autorizado"
                    ],
                    required: true
                },
                {
                    type: PIECE_TYPES.DNI,
                    name: "guardian2Dni",
                    column: "guardian2_dni",
                    label: "DNI / NIE",
                    autocomplete: "off",
                    required: true
                },
                {
                    type: PIECE_TYPES.TEL,
                    name: "guardian2Phone",
                    column: "guardian2_phone",
                    label: "Teléfono de contacto (preferiblemente con WhatsApp)",
                    placeholder: "Ej. 600 000 000",
                    autocomplete: "off",
                    clarification: "Indique un número con WhatsApp si es posible.",
                    minDigits: 9,
                    required: true
                },
                {
                    type: PIECE_TYPES.EMAIL,
                    name: "guardian2Email",
                    column: "guardian2_email",
                    label: "Correo electrónico",
                    placeholder: "nombre@correo.com",
                    autocomplete: "off",
                    required: true
                }
            ]
        },

        // Teléfono alternativo de emergencia
        {
            type: PIECE_TYPES.SECTION,
            title: "Contacto de emergencia",
            children: [
                {
                    type: PIECE_TYPES.TEL,
                    name: "emergencyPhone",
                    column: "emergency_phone",
                    label: "Teléfono alternativo de emergencia (opcional)",
                    placeholder: "Otro número de contacto",
                    minDigits: 9,
                    required: false
                }
            ]
        },

        // Bloque 3: Datos del/de la menor
        {
            type: PIECE_TYPES.SECTION,
            title: "3. Datos del/de la menor",
            children: [
                {
                    type: PIECE_TYPES.SHORT_TEXT,
                    name: "childName",
                    column: "child_name",
                    label: "Nombre y apellidos del niño/a o joven",
                    placeholder: "Nombre y apellidos",
                    required: true
                },
                {
                    type: PIECE_TYPES.DNI,
                    name: "childDni",
                    column: "child_dni",
                    label: "DNI / NIE del/de la menor (opcional)",
                    clarification: "Indícalo si el/la menor ya dispone de documento.",
                    required: false
                },
                {
                    type: PIECE_TYPES.DATE,
                    name: "birthDate",
                    column: "birth_date",
                    label: "Fecha de nacimiento",
                    maxToday: true,
                    minAge: 6,
                    maxAge: 16,
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "choirExperience",
                    column: "choir_experience",
                    label: "¿Proviene de algún coro?",
                    yesLabel: "Sí",
                    noLabel: "No",
                    required: true
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    showIf: { field: "choirExperience", equals: "si" },
                    name: "choirsParticipated",
                    column: "choirs_participated",
                    label: "Indique el/los coros en los que ha participado",
                    rows: 3,
                    required: true
                },
                {
                    type: PIECE_TYPES.BOOLEAN_CHOICE,
                    name: "musicSchoolStudent",
                    column: "music_school_student",
                    label: "¿Estudia en algún centro de enseñanza musical?",
                    yesLabel: "Sí",
                    noLabel: "No",
                    required: true
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    showIf: { field: "musicSchoolStudent", equals: "si" },
                    name: "musicSchools",
                    column: "music_schools",
                    label: "Indique el/los centros de enseñanza musical en los que estudia",
                    rows: 3,
                    required: true
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "medicalNotes",
                    column: "medical_notes",
                    label: "¿Tiene alguna alergia, intolerancia o condición médica que debamos tener en cuenta durante los ensayos o conciertos?",
                    rows: 2,
                    placeholder: "Indique lo que considere necesario (opcional)",
                    required: false
                },
                {
                    type: PIECE_TYPES.LONG_TEXT,
                    name: "otherObservations",
                    column: "other_observations",
                    label: "¿Tiene alguna otra observación que pueda influir durante el trascurso y la organización de los ensayos y conciertos?",
                    rows: 2,
                    placeholder: "Indique lo que considere necesario (opcional)",
                    required: false
                }
            ]
        },

        // Bloque 4: Autorizaciones y protección de datos
        {
            type: PIECE_TYPES.SECTION,
            title: "4. Autorizaciones y protección de datos",
            children: [
                {
                    type: PIECE_TYPES.CONSENT_CHECKBOX,
                    name: "authorization",
                    column: "authorization_accepted",
                    label: "Autorización de participación",
                    text: "Confirmo que soy el padre, madre o tutor/a legal del menor (o cuento con su autorización expresa) y autorizo su participación en el Coro Infantil de la OCGC.",
                    required: true
                },
                {
                    type: PIECE_TYPES.CONSENT_CHECKBOX,
                    name: "dataProtection",
                    column: "data_protection_accepted",
                    label: "Protección de datos",
                    text: "Acepto que los datos facilitados sean tratados únicamente para la gestión del Coro Infantil y la comunicación relacionada con este proyecto musical.",
                    required: true
                }
            ]
        },

        {
            type: PIECE_TYPES.SUBMIT_FOOTER,
            submitLabel: "Enviar registro",
            submittingLabel: "Enviando…"
        }
    ]
};

export const REGISTRO_CORO_INFANTIL_THANK_YOU = {
    title: "¡Registro completado!",
    message:
        "Muchas gracias por completar el registro del Coro Infantil OCGC (El Señor de los Anillos). Hemos guardado correctamente todos los datos.",
    nextStep: {
        label: "Próximo paso",
        text: "Nos pondremos en contacto contigo por teléfono o correo electrónico con la información para el inicio de los ensayos."
    },
    footnote: "Ya puedes cerrar esta pestaña."
};
