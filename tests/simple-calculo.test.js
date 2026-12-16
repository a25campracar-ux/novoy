// NoVoy simple · cálculo con los datos de 2º DAW (pruebas mínimas de plan-construccion-simple.md).
const assert = require('assert');
const D = require('../site/simple/datos.js');
const C = require('../site/simple/calculo.js');

const cerca = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, (msg || '') + ': ' + a + ' ≠ ' + b);
const igualFrac = (obt, esp, msg) => {
  assert.deepStrictEqual(Object.keys(obt).sort(), Object.keys(esp).sort(), msg);
  Object.keys(esp).forEach((k) => cerca(obt[k], esp[k], msg + ' ' + k));
};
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

// --- falta sin módulo (Ermengol, semana 16) se ve aparte
let r = C.resolver({ fecha: '2027-01-19', hora: '08:00' });
assert.strictEqual(r.sinModulo, 1);
assert.strictEqual(C.resumen([{ fecha: '2027-01-19', hora: '08:00' }], 2).sinModulo, 1);

// --- 2 h el martes 13/10/2026 en PROJ (Pol, semana 5): 8/7 a DSERVIDOR y 6/7 a CTR (A y B igual)
r = C.resolver({ fecha: '2026-10-13', etiqueta: 'PROJ', horas: 2 });
igualFrac(r.B, { DSERVIDOR: 8 / 7, CTR: 6 / 7 }, 'PROJ martes B');
igualFrac(r.A, { DSERVIDOR: 8 / 7, CTR: 6 / 7 }, 'PROJ martes A');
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
cerca(m.margen, 66 * 0.25 - 1, 'margen DCLIENT');

// --- E.CLI en semana 15 (Álvaro reparte 2/6 a DCLIENT): A entera, B 1/3; se enseña A
m = C.resumen([{ fecha: '2027-01-13', hora: '10:00', etiqueta: 'E.CLI' }], 2).modulos.find((x) => x.modulo === 'DCLIENT');
cerca(m.faltasA, 1, 'E.CLI A'); cerca(m.faltasB, 1 / 3, 'E.CLI B');
cerca(m.margen, m.margenA, 'se enseña A'); assert.strictEqual(m.cuenta, 'A');
assert.strictEqual(m.puedeSerMenos, true);

// --- módulo con 0 h en el trimestre no sale; IPO II aproximado con 1 h de colchón
let res = C.resumen([], 1);
assert.ok(!res.modulos.some((x) => x.modulo === 'CHATBOTS'), 'CHATBOTS no sale en el 1r');
assert.strictEqual(res.modulos.length, 6);
assert.strictEqual(C.resumen([], 2).modulos.length, 7);
m = res.modulos.find((x) => x.modulo === 'IPO II');
assert.strictEqual(m.aproximado, true); cerca(m.margen, 22 * 0.25 - 1, 'IPO II colchón');
// una hora marcada CHATBOTS en el 1r (sin horas de CHATBOTS) va a DCLIENT también en A
igualFrac(C.resolver({ fecha: '2026-10-14', hora: '08:00' }).A, { DCLIENT: 1 }, 'CHATBOTS 1r → A como B');

// --- justificadas y vaga cuentan igual
m = C.resumen([{ fecha: '2026-10-14', hora: '10:00', justificada: true }, { fecha: '2026-10-14', hora: '11:30', vaga: true }], 1).modulos.find((x) => x.modulo === 'DCLIENT');
cerca(m.faltas, 2, 'justificada + vaga');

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

console.log('simple-calculo: todo correcto');
