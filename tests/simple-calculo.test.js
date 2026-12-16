// NoVoy simple · cálculo con los datos de 2º DAW (pruebas mínimas de plan-construccion-simple.md).
const assert = require('assert');
const D = require('../site/simple/datos.js');
const C = require('../site/simple/calculo.js');

const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, (msg || '') + ': ' + a + ' ≠ ' + b);
const igualFrac = (obt, esp, msg) => {
  assert.deepStrictEqual(Object.keys(obt).sort(), Object.keys(esp).sort(), msg);
  Object.keys(esp).forEach((k) => cerca(obt[k], esp[k], msg + ' ' + k));
};
let res;
const suma = (o) => Object.values(o).reduce((a, b) => a + b, 0);

// --- la hoja tiene 33 semanas en cada fila
D.modulos.forEach((m) => assert.strictEqual(D.hoja[m].length, 33, m));

// --- totales por trimestre
const esperados = {
  DCLIENT: [66, 26, 8], CHATBOTS: [0, 16, 16], Desplegament: [40, 16, 16],
  DSERVIDOR: [47, 28, 16], CTR: [30, 21, 12], PROJECTE: [4, 76, 119]
};
Object.keys(esperados).forEach((m) => [1, 2, 3].forEach((t) => assert.strictEqual(C.totales(t)[m], esperados[m][t - 1], m + ' T' + t)));
[1, 2, 3].forEach((t) => assert.strictEqual(C.totales(t)['IPO II'], 22, 'IPO II T' + t));

// --- cuenta B: las semanas de proyecto (verdes: 1–3, 11–13, 24–27) pasan sus horas a PROJECTE
const esperadosB = {
  DCLIENT: [42, 14, 0], CHATBOTS: [0, 16, 0], Desplegament: [24, 8, 0],
  DSERVIDOR: [25, 20, 0], CTR: [24, 15, 0], PROJECTE: [72, 110, 187]
};
Object.keys(esperadosB).forEach((m) => [1, 2, 3].forEach((t) => assert.strictEqual(C.totales(t, 'B')[m], esperadosB[m][t - 1], m + ' B T' + t)));
[1, 2, 3].forEach((t) => {
  const sum = (o) => D.modulos.reduce((a, m) => a + o[m], 0);
  assert.strictEqual(sum(C.totales(t, 'B')), sum(C.totales(t, 'A')), 'B reparte las mismas horas T' + t);
});

// --- cada semana suma 17 h (13 h la semana 16: Ermengol no tiene horas)
for (let s = 1; s <= 33; s++) {
  const h = D.modulos.reduce((a, m) => a + D.hoja[m][s - 1], 0);
  assert.strictEqual(h, s === 16 ? 13 : 17, 'semana ' + s);
}

// --- PROJECTE por profe cuadra con la fila PROJECTE de la hoja
for (let s = 1; s <= 33; s++) assert.strictEqual(suma(D.projectePorProfe[s] || {}), D.hoja.PROJECTE[s - 1], 'PROJECTE semana ' + s);

// --- en cada semana, las horas de cada profe en la hoja (con PROJECTE) son las de su horario, o 0
const enHorario = {}; D.horario.forEach((b) => { if (b.profe) enHorario[b.profe] = (enHorario[b.profe] || 0) + 1; });
assert.deepStrictEqual(enHorario, { 'Carles': 2, 'Álvaro': 6, 'Ermengol': 4, 'Pol': 7 });
for (let s = 1; s <= 33; s++) Object.keys(D.profes).forEach((p) => {
  const h = suma(C.horasProfe(s, p));
  assert.ok(h === 0 || h === enHorario[p], p + ' semana ' + s + ': ' + h + ' h');
});

// --- la tabla de lunes: lunes de verdad, de 7 en 7, semanas 1–33 sin huecos
D.lunes.forEach(([l], i) => {
  assert.strictEqual(C.diaSemana(l), 1, l + ' es lunes');
  if (i) assert.strictEqual(Date.parse(l) - Date.parse(D.lunes[i - 1][0]), 7 * 864e5, l);
});
assert.deepStrictEqual(D.lunes.map((x) => x[1]).filter(Boolean), Array.from({ length: 33 }, (_, i) => i + 1));

// --- semana(fecha)
assert.strictEqual(C.semana('2026-09-14'), 1);
assert.strictEqual(C.semana('2026-12-07'), 13);
assert.strictEqual(C.semana('2026-12-23'), null);
assert.strictEqual(C.semana('2027-01-11'), 15);
assert.strictEqual(C.semana('2027-03-24'), null);
assert.strictEqual(C.semana('2027-03-29'), 25);
assert.strictEqual(C.semana('2026-09-11'), null, 'antes del curso');
assert.strictEqual(C.semana('2027-06-01'), null, 'después del curso');
assert.strictEqual(C.semana('2026-10-16'), 5, 'viernes');
assert.strictEqual(C.trimestre('2026-11-27'), 1);
assert.strictEqual(C.trimestre('2026-11-30'), 2);
assert.strictEqual(C.trimestre('2027-03-08'), 3);

// --- destino(fecha, bloque): los ejemplos del plan
const bloque = (dia, hora) => D.horario.find((b) => b.dia === dia && b.hora === hora);
igualFrac(C.destino('2026-10-13', bloque(2, '10:00')), { DSERVIDOR: 4 / 7, CTR: 3 / 7 }, 'Pol semana 5');
igualFrac(C.destino('2027-01-13', bloque(3, '10:00')), { DCLIENT: 2 / 6, CHATBOTS: 4 / 6 }, 'Álvaro semana 15');
igualFrac(C.destino('2026-11-17', bloque(2, '08:00')), { PROJECTE: 1 }, 'Ermengol semana 10');
['Álvaro', 'Ermengol', 'Pol'].forEach((p) => {
  const b = D.horario.find((x) => x.profe === p);
  igualFrac(C.destino('2027-02-15', b), { PROJECTE: 1 }, p + ' semana 20');
});
igualFrac(C.destino('2027-02-15', bloque(1, '08:00')), { 'IPO II': 1 }, 'IPO II');
igualFrac(C.destino('2026-10-12', bloque(1, '10:00')), {}, 'TUT');
igualFrac(C.destino('2027-01-19', bloque(2, '08:00')), {}, 'Ermengol semana 16');

// --- semana de proyecto (semana 12): B todo a PROJECTE menos IPO II y TUT; A sigue la etiqueta
igualFrac(C.destino('2026-12-02', bloque(3, '10:00')), { PROJECTE: 1 }, 'E.CLI semana 12 B');
igualFrac(C.destinoA('2026-12-02', bloque(3, '10:00')), { DCLIENT: 1 }, 'E.CLI semana 12 A');
igualFrac(C.destino('2026-12-01', bloque(2, '10:00')), { PROJECTE: 1 }, 'PROJ Pol semana 12 B');
igualFrac(C.destinoA('2026-12-01', bloque(2, '10:00')), { DSERVIDOR: 0.5, CTR: 0.5 }, 'PROJ Pol semana 12 A');

// --- cuenta A del PROJ: Pol 1 h CTR + 1 h E.SER; Álvaro → DCLIENT; Ermengol → Desplegament;
// si la hoja da a ese profe horas de PROJECTE esa semana, se sigue la hoja
igualFrac(C.destinoA('2026-10-13', bloque(2, '11:30')), { DSERVIDOR: 0.5, CTR: 0.5 }, 'PROJ Pol semana 5 A');
igualFrac(C.destinoA('2027-01-14', bloque(4, '10:00')), { DCLIENT: 1 }, 'PROJ Álvaro semana 15 A');
igualFrac(C.destinoA('2026-10-16', bloque(5, '08:00')), { Desplegament: 1 }, 'PROJ Ermengol semana 5 A');
igualFrac(C.destinoA('2026-11-20', bloque(5, '08:00')), { PROJECTE: 1 }, 'PROJ Ermengol semana 10 A: hoja');
igualFrac(C.destinoA('2027-02-16', bloque(2, '10:00')), { PROJECTE: 1 }, 'PROJ Pol semana 20 A: hoja');
igualFrac(C.destinoA('2027-01-22', bloque(5, '08:00')), { Desplegament: 1 }, 'PROJ Ermengol semana 16 A');
igualFrac(C.destino('2026-11-30', bloque(1, '08:00')), { 'IPO II': 1 }, 'IPO II en semana de proyecto');
igualFrac(C.destino('2026-11-30', bloque(1, '10:00')), {}, 'TUT en semana de proyecto');

// --- falta sin módulo (Ermengol, semana 16) se ve aparte
let r = C.resolver({ fecha: '2027-01-19', hora: '08:00' });
assert.strictEqual(r.sinModulo, 1);
assert.strictEqual(C.resumen([{ fecha: '2027-01-19', hora: '08:00' }], 2).sinModulo, 1);

// --- 2 h el martes 13/10/2026 en PROJ (Pol, semana 5): B 8/7 a DSERVIDOR y 6/7 a CTR; A 1 h y 1 h
r = C.resolver({ fecha: '2026-10-13', etiqueta: 'PROJ', horas: 2 });
igualFrac(r.B, { DSERVIDOR: 8 / 7, CTR: 6 / 7 }, 'PROJ martes B');
igualFrac(r.A, { DSERVIDOR: 1, CTR: 1 }, 'PROJ martes A');
// sin horas en la lista: las del bloque de Pol ese día (2 h)
igualFrac(C.resolver({ fecha: '2026-10-13', etiqueta: 'PROJ' }).B, { DSERVIDOR: 8 / 7, CTR: 6 / 7 }, 'PROJ sin horas');
// PROJ el jueves → Álvaro; el viernes → Ermengol
igualFrac(C.resolver({ fecha: '2026-10-15', etiqueta: 'PROJ', horas: 1 }).B, { DCLIENT: 1 }, 'PROJ jueves');
igualFrac(C.resolver({ fecha: '2026-10-16', etiqueta: 'PROJ', horas: 1 }).B, { Desplegament: 1 }, 'PROJ viernes');
assert.ok(C.resolver({ fecha: '2026-10-12', etiqueta: 'PROJ' }).dudosa, 'PROJ el lunes no tiene profe');

// --- 3 retrasos en DCLIENT en el 1r trimestre = 1 h
const retrasos = ['2026-10-05', '2026-10-07', '2026-10-14'].map((fecha) => ({ fecha, etiqueta: 'E.CLI', horas: 1, retraso: true }));
let m = C.resumen(retrasos, 1).modulos.find((x) => x.modulo === 'DCLIENT');
cerca(m.faltasA, 1, 'retrasos A'); cerca(m.faltasB, 1, 'retrasos B');
cerca(m.margenA, 66 * 0.25 - 1, 'margen DCLIENT A');
cerca(m.margenB, 42 * 0.25 - 1, 'margen DCLIENT B (sin las semanas de proyecto)');
cerca(m.margen, 42 * 0.25 - 1, 'se enseña el más bajo'); assert.strictEqual(m.cuenta, 'B');

// --- E.CLI en semana 15 (Álvaro reparte 2/6 a DCLIENT): A entera, B 1/3
// (el plan decía «se enseña A»: con las semanas de proyecto, B tiene menos total y su margen es más bajo)
m = C.resumen([{ fecha: '2027-01-13', hora: '10:00', etiqueta: 'E.CLI' }], 2).modulos.find((x) => x.modulo === 'DCLIENT');
cerca(m.faltasA, 1, 'E.CLI A'); cerca(m.faltasB, 1 / 3, 'E.CLI B');
cerca(m.margenA, 26 * 0.25 - 1, 'margen A'); cerca(m.margenB, 14 * 0.25 - 1 / 3, 'margen B');
cerca(m.margen, Math.min(m.margenA, m.margenB), 'se enseña el más bajo');
assert.strictEqual(m.puedeSerMenos, true);
// con los mismos totales en las dos cuentas (CHATBOTS en el 2n), la falta entera de A es la que manda
m = C.resumen([{ fecha: '2027-01-13', hora: '08:00', etiqueta: 'CHATBOTS' }], 2).modulos.find((x) => x.modulo === 'CHATBOTS');
cerca(m.faltasA, 1, 'CHATBOTS A'); cerca(m.faltasB, 4 / 6, 'CHATBOTS B'); assert.strictEqual(m.cuenta, 'A');

// --- 3r trimestre: en la cuenta B los módulos no tienen horas (todo es proyecto): solo cuenta A
res = C.resumen([], 3);
m = res.modulos.find((x) => x.modulo === 'DCLIENT');
assert.strictEqual(m.cuenta, 'A'); assert.strictEqual(m.margenB, null); cerca(m.margen, 2, 'DCLIENT T3');
assert.strictEqual(res.modulos.find((x) => x.modulo === 'PROJECTE').total, 119, 'PROJECTE T3 enseña el total más bajo (A)');

// --- módulo con 0 h en el trimestre no sale; IPO II aproximado con 1 h de colchón
res = C.resumen([], 1);
assert.ok(!res.modulos.some((x) => x.modulo === 'CHATBOTS'), 'CHATBOTS no sale en el 1r');
assert.strictEqual(res.modulos.length, 6);
assert.strictEqual(C.resumen([], 2).modulos.length, 7);
m = res.modulos.find((x) => x.modulo === 'IPO II');
assert.strictEqual(m.aproximado, true); cerca(m.margen, 22 * 0.25 - 1, 'IPO II colchón');
// una hora marcada CHATBOTS en el 1r (sin horas de CHATBOTS) va a DCLIENT también en A
igualFrac(C.resolver({ fecha: '2026-10-14', hora: '08:00' }).A, { DCLIENT: 1 }, 'CHATBOTS 1r → A como B');

// --- las justificadas cuentan igual; la vaga no cuenta (el centro lo cambió)
m = C.resumen([{ fecha: '2026-10-14', hora: '10:00', justificada: true }, { fecha: '2026-10-14', hora: '11:30', vaga: true }], 1).modulos.find((x) => x.modulo === 'DCLIENT');
cerca(m.faltas, 1, 'justificada sí, vaga no');
assert.strictEqual(C.estadoHora('2026-10-14', '11:30', [{ fecha: '2026-10-14', hora: '11:30', vaga: true }], []), 'falta', 'la hora de vaga queda contestada');

// --- semáforo: con margen sobrado, faltar el martes 13/10 es verde
let sem = C.semaforo('2026-10-13', []);
assert.strictEqual(sem.color, 'verde'); assert.strictEqual(sem.clases, 4);
// con el margen justo (Desplegament: 9 de 10 h), faltar el martes entero (2 h de DAW) lo pone en rojo

const nueve = [];
['2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06'].forEach((fecha) => nueve.push({ fecha, hora: '08:00' }, { fecha, hora: '09:00' }));
nueve.push({ fecha: '2026-09-18', hora: '08:00' }); // viernes semana 1: PROJ con Ermengol → Desplegament
cerca(C.resumen(nueve, 1).modulos.find((x) => x.modulo === 'Desplegament').faltas, 9, 'nueve horas');
sem = C.semaforo('2026-10-13', nueve);
assert.strictEqual(sem.color, 'rojo'); assert.strictEqual(sem.modulo, 'Desplegament');
// ámbar: margen después en el 25 % del límite o menos (Desplegament con 6 h: queda 10 − 8 = 2 ≤ 2,5)
sem = C.semaforo('2026-10-13', nueve.slice(0, 6));
assert.strictEqual(sem.color, 'ambar');
// las clases ya apuntadas no se vuelven a sumar
sem = C.semaforo('2026-10-13', nueve.concat([{ fecha: '2026-10-13', hora: '08:00', retraso: true }, { fecha: '2026-10-13', hora: '09:00', retraso: true }]));
assert.strictEqual(sem.clases, 2); assert.notStrictEqual(sem.modulo, 'Desplegament');
// sin clase
assert.strictEqual(C.semaforo('2026-12-23', []).color, null);
assert.strictEqual(C.semaforo('2026-10-17', []).color, null, 'sábado');

// --- festivos: no hay clase, pero la semana sigue contando (los totales salen de la hoja)
assert.strictEqual(C.semana('2026-12-08'), 13);
assert.strictEqual(C.hayClase('2026-12-08'), false);
assert.strictEqual(C.semaforo('2026-12-08', []).color, null);
assert.strictEqual(C.semaforo('2026-12-08', []).motivo, 'Inmaculada');
assert.strictEqual(C.hayClase('2026-12-09'), true);
assert.strictEqual(C.hayClase('2026-12-09', ['2026-12-09']), false, 'día que el alumno dice que no hubo clase');

// --- clases del día: sin TUT, juntando horas seguidas del mismo módulo y profe (el patio no las separa)
let cl = C.clasesDia('2026-12-14');
assert.deepStrictEqual(cl.map((c) => [c.etiqueta, c.desde, c.hasta, c.horas.length]), [['IPO II', '08:00', '10:00', 2], ['E.CLI', '11:30', '12:30', 1]]);
cl = C.clasesDia('2026-12-15');
assert.deepStrictEqual(cl.map((c) => [c.etiqueta, c.profe, c.desde, c.hasta]), [['DAW', 'Ermengol', '08:00', '10:00'], ['PROJ', 'Pol', '10:00', '12:30']]);
assert.deepStrictEqual(C.clasesDia('2026-12-16').map((c) => c.etiqueta), ['CHATBOTS', 'E.SER', 'E.CLI']);

// --- estado de cada hora y horas pendientes
const fui = ['2026-12-15 08:00', '2026-12-15 09:00'];
const faltas15 = [{ fecha: '2026-12-15', hora: '10:00' }, { fecha: '2026-12-15', hora: '11:30', retraso: true }];
assert.strictEqual(C.estadoHora('2026-12-15', '08:00', faltas15, fui), 'fui');
assert.strictEqual(C.estadoHora('2026-12-15', '10:00', faltas15, fui), 'falta');
assert.strictEqual(C.estadoHora('2026-12-15', '11:30', faltas15, fui), 'retraso');
assert.strictEqual(C.estadoHora('2026-12-15', '10:00', [], []), null);
assert.deepStrictEqual(C.pendientes('2026-12-15', faltas15, fui), []);
assert.deepStrictEqual(C.pendientes('2026-12-15', faltas15, []), ['08:00', '09:00']);
assert.deepStrictEqual(C.pendientes('2026-12-14', [], []), ['08:00', '09:00', '11:30'], 'TUT no se pregunta');
// una falta de iEduca sin hora cubre las horas de ese profe ese día
assert.deepStrictEqual(C.pendientes('2026-12-15', [{ fecha: '2026-12-15', etiqueta: 'PROJ' }], fui), []);

// --- próximos días con clase (salta fin de semana, vacaciones y festivos)
assert.deepStrictEqual(C.diasClase('2026-12-16', 3), ['2026-12-17', '2026-12-18', '2027-01-11']);
assert.deepStrictEqual(C.diasClase('2026-12-04', 2), ['2026-12-07', '2026-12-09'], 'el 08/12 es festivo');
assert.strictEqual(C.proximaClase('2026-12-19'), '2027-01-11');
assert.strictEqual(C.proximaClase('2027-05-28'), null, 'después del curso');
assert.strictEqual(C.diasClase('2026-12-16', 15).length, 15);

// --- días sin contestar: los 7 anteriores con clase; tras vacaciones, la última semana con clase
assert.deepStrictEqual(C.diasSinContestar('2026-12-16', [], []), ['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14', '2026-12-15']);
const fui14 = ['08:00', '09:00', '11:30'].map((h) => '2026-12-14 ' + h);
assert.deepStrictEqual(C.diasSinContestar('2026-12-16', faltas15, fui.concat(fui14), ['2026-12-09']), ['2026-12-10', '2026-12-11']);
assert.deepStrictEqual(C.diasSinContestar('2027-01-11', [], []), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18']);
assert.deepStrictEqual(C.diasSinContestar('2026-09-14', [], []), [], 'primer día de curso');

// --- semáforo: las horas a las que fue no se suman
sem = C.semaforo('2026-10-13', nueve, ['2026-10-13 08:00', '2026-10-13 09:00']);
assert.strictEqual(sem.clases, 2); assert.ok(!sem.filas.some((f) => f.modulo === 'Desplegament'));

console.log('simple-calculo: todo correcto');
