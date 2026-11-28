export const PROGRAM_CONFIG = {
    name: "DVOŘÁK 8",
    nameSlug: "dvorak_8",
    exportFileName: "respuestas_${nameSlug}.xlsx",

    // Agrupaciones del programa. Una agrupación solo aparece en el formulario
    // si existe su archivo de fechas con al menos una fecha válida.
    groupOrder: ['orquesta'],
    groups: {
        orquesta: {
            label: 'Orquesta',
            fechas: 'assets/fechas_ensayos_orquesta.txt',
            planificacion: 'assets/planificacion_orquesta.pdf'
        },
        coro: {
            label: 'Coro',
            fechas: 'assets/fechas_ensayos_coro.txt',
            planificacion: 'assets/planificacion_coro.pdf'
        }
    },

    instrumentOptions: {
        orquesta: [
            'Arpa', 'Clarinete', 'Contrabajo', 'Fagot', 'Flauta', 'Oboe',
            'Órgano', 'Percusión', 'Piano', 'Trombón', 'Trompa', 'Trompeta',
            'Tuba', 'Viola', 'Violín primero', 'Violín segundo', 'Violonchelo', 'Guitarra', 'Bajo', 'Otro'
        ],
        coro: ['Soprano', 'Alto', 'Tenor', 'Bajo', 'Otro']
    },

    afternoonRehearsals: [
        { date: '12/12/2026', label: 'Sábado 12 de diciembre'},
        { date: '09/01/2027', label: 'Sábado 9 de enero'}
    ]
};
