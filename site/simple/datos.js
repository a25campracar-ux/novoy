/* NoVoy simple · Datos fijos de 2º DAW (Institut Pedralbes), curso 2026-27.
   Solo datos: horario de Gestcen, hoja de planificación del Moodle («2DAW Projecte»), lunes de cada
   semana, trimestres y reglas. La lógica está en calculo.js. Profes solo con el nombre de pila. */
(function (root) {
  'use strict';

  // Horario semanal (igual todo el curso). dia: 1 = lunes … 5 = viernes. Bloques de 1 h.
  // etiqueta = la de Gestcen / iEduca. profe = null cuando la hora no sale de la hoja.
  const B = (dia, hora, etiqueta, profe) => ({ dia, hora, etiqueta, profe });
  const horario = [
    B(1, '08:00', 'IPO II', 'Carles'), B(1, '09:00', 'IPO II', 'Carles'), B(1, '10:00', 'TUT', null), B(1, '11:30', 'E.CLI', 'Álvaro'),
    B(2, '08:00', 'DAW', 'Ermengol'), B(2, '09:00', 'DAW', 'Ermengol'), B(2, '10:00', 'PROJ', 'Pol'), B(2, '11:30', 'PROJ', 'Pol'),
    B(3, '08:00', 'CHATBOTS', 'Álvaro'), B(3, '09:00', 'E.SER', 'Pol'), B(3, '10:00', 'E.CLI', 'Álvaro'), B(3, '11:30', 'E.CLI', 'Álvaro'),
    B(4, '08:00', 'E.SER', 'Pol'), B(4, '09:00', 'E.SER', 'Pol'), B(4, '10:00', 'PROJ', 'Álvaro'), B(4, '11:30', 'PROJ', 'Álvaro'),
    B(5, '08:00', 'PROJ', 'Ermengol'), B(5, '09:00', 'PROJ', 'Ermengol'), B(5, '10:00', 'CTR', 'Pol'), B(5, '11:30', 'CTR', 'Pol')
  ];

  // Módulos de la hoja, en el orden de la hoja. IPO II va aparte (no está en la hoja).
  const modulos = ['DCLIENT', 'CHATBOTS', 'Desplegament', 'DSERVIDOR', 'CTR', 'PROJECTE'];
  const IPO = 'IPO II';

  // Profe → sus módulos de la hoja (sin PROJECTE, que va en projectePorProfe).
  const profes = {
    'Álvaro': ['DCLIENT', 'CHATBOTS'],
    'Ermengol': ['Desplegament'],
    'Pol': ['DSERVIDOR', 'CTR']
  };

  // Hoja: horas de cada módulo en las semanas 1–33 (índice 0 = semana 1).
  //            | 1r trimestre (1–11)     | 2n trimestre (12–22)            | 3r trimestre (23–33)
  const hoja = {
    DCLIENT:      [6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6,  6, 6, 6, 2, 2, 2, 2, 0, 0, 0, 0,  0, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0],
    CHATBOTS:     [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,  0, 0, 0, 4, 4, 4, 4, 0, 0, 0, 0,  0, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0],
    Desplegament: [4, 4, 4, 4, 4, 4, 4, 4, 4, 0, 4,  4, 4, 4, 4, 0, 0, 0, 0, 0, 0, 0,  0, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0],
    DSERVIDOR:    [6, 6, 6, 5, 4, 3, 3, 3, 3, 4, 4,  4, 4, 4, 4, 4, 4, 4, 0, 0, 0, 0,  0, 4, 4, 4, 4, 0, 0, 0, 0, 0, 0],
    CTR:          [1, 1, 1, 2, 3, 4, 4, 4, 4, 3, 3,  3, 3, 3, 3, 3, 3, 3, 0, 0, 0, 0,  0, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0],
    PROJECTE:     [0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0,  0, 0, 0, 0, 0, 4, 4, 17, 17, 17, 17,  17, 0, 0, 0, 0, 17, 17, 17, 17, 17, 17]
  };

  // De qué profe salen las horas de PROJECTE cada semana (las semanas que no salen aquí: 0).
  const todos = { 'Álvaro': 6, 'Ermengol': 4, 'Pol': 7 };
  const projectePorProfe = { 10: { 'Ermengol': 4 }, 17: { 'Ermengol': 4 }, 18: { 'Ermengol': 4 } };
  [19, 20, 21, 22, 23, 28, 29, 30, 31, 32, 33].forEach((s) => { projectePorProfe[s] = todos; });

  // Semanas de proyecto (en verde en la hoja): todas las horas cuentan para PROJECTE, menos IPO II.
  // La hoja sigue poniendo horas de módulo esas semanas (y la columna de horas totales las cuenta),
  // así que la cuenta A usa la hoja tal cual y la B pasa esas horas a PROJECTE. Se enseña el peor margen.
  const semanasProyecto = [1, 2, 3, 11, 12, 13, 24, 25, 26, 27];

  // Horas totales de cada módulo según la columna C de la hoja (no se usan para el cálculo: solo comparar).
  const horasCurriculo = { DCLIENT: 99, CHATBOTS: 33, Desplegament: 66, DSERVIDOR: 99, CTR: 66, PROJECTE: 198 };

  // Lunes de cada semana, de la cabecera de la hoja. semana null = vacaciones (sin número).
  const lunes = [
    ['2026-09-14', 1], ['2026-09-21', 2], ['2026-09-28', 3], ['2026-10-05', 4], ['2026-10-12', 5],
    ['2026-10-19', 6], ['2026-10-26', 7], ['2026-11-02', 8], ['2026-11-09', 9], ['2026-11-16', 10],
    ['2026-11-23', 11], ['2026-11-30', 12], ['2026-12-07', 13], ['2026-12-14', 14],
    ['2026-12-21', null], ['2026-12-28', null], ['2027-01-04', null],
    ['2027-01-11', 15], ['2027-01-18', 16], ['2027-01-25', 17], ['2027-02-01', 18], ['2027-02-08', 19],
    ['2027-02-15', 20], ['2027-02-22', 21], ['2027-03-01', 22], ['2027-03-08', 23], ['2027-03-15', 24],
    ['2027-03-22', null],
    ['2027-03-29', 25], ['2027-04-05', 26], ['2027-04-12', 27], ['2027-04-19', 28], ['2027-04-26', 29],
    ['2027-05-03', 30], ['2027-05-10', 31], ['2027-05-17', 32], ['2027-05-24', 33]
  ];

  // Festivos en días de clase (no cambian los totales, que salen de la hoja: solo Hoy y Simular).
  // Los días de libre disposición del centro no se saben: en Hoy, «No hubo clase».
  const festivos = [
    ['2026-09-24', 'La Mercè (Barcelona)'],
    ['2026-10-12', 'Fiesta Nacional'],
    ['2026-12-08', 'Inmaculada'],
    ['2027-03-29', 'Lunes de Pascua'],
    ['2027-05-17', 'Segunda Pascua (Barcelona, por confirmar)']
  ];

  // Trimestres por número de semana.
  const trimestres = [{ n: 1, desde: 1, hasta: 11 }, { n: 2, desde: 12, hasta: 22 }, { n: 3, desde: 23, hasta: 33 }];

  // Etiqueta de iEduca / Gestcen → módulo (cuenta A). PROJ se resuelve con la hoja (cuenta B).
  const etiquetas = { 'E.CLI': 'DCLIENT', 'E.SER': 'DSERVIDOR', 'DAW': 'Desplegament', 'CTR': 'CTR', 'CHATBOTS': 'CHATBOTS', 'IPO II': IPO };

  // Falta de iEduca sin hora: qué profe es según la etiqueta (y el día, para PROJ).
  const profePorEtiqueta = { 'E.CLI': 'Álvaro', 'CHATBOTS': 'Álvaro', 'E.SER': 'Pol', 'CTR': 'Pol', 'DAW': 'Ermengol' };
  const profeProjPorDia = { 2: 'Pol', 4: 'Álvaro', 5: 'Ermengol' };

  // Una hora de PROJ en una semana en que la hoja no da horas de PROJECTE a ese profe (cuenta A):
  // Pol reparte sus 2 h en 1 de CTR y 1 de E.SER (no se sabe cuál va primero: cada hora, mitad y mitad);
  // Álvaro → E.CLI; Ermengol → DAW. Dicho por el autor el 18/11 y el 16/12/2026.
  const projReparto = { 'Pol': { DSERVIDOR: 0.5, CTR: 0.5 }, 'Álvaro': { DCLIENT: 1 }, 'Ermengol': { Desplegament: 1 } };

  const reglas = {
    limite: 0.25,              // 25 % de las horas del módulo en el trimestre
    justificadasCuentan: true, // cuentan igual
    vagaCuenta: false,         // la huelga no cuenta (el centro lo cambió; antes del 16/12/2026 contaba)
    retrasosPorHora: 3,        // 3 retrasos en el mismo módulo = 1 h
    ipoHorasSemana: 2,         // IPO II: 2 h los lunes, total aproximado
    ipoColchon: 1,             // se resta 1 h al margen de IPO II
    avisoDiferencia: 0.25,     // A y B separados más de esto → «puede ser menos»
    ambarMinimo: 1             // ámbar si el margen queda en el 25 % del límite o menos, mínimo 1 h
  };

  const api = { horario, modulos, IPO, profes, hoja, projectePorProfe, semanasProyecto, horasCurriculo, festivos, lunes, trimestres, etiquetas, profePorEtiqueta, profeProjPorDia, projReparto, reglas };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NVDatos = api;
})(this);
