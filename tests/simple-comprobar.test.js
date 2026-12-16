// NoVoy simple · Comprobar: lista de iEduca (inventada, con el formato real: una fila por sesión).
const assert = require('assert');
const K = require('../site/simple/comprobar.js');
const C = require('../site/simple/calculo.js');

const LISTA = [
  'Data\tHora\tMatèria\tTipus',
  '\t13/10/2026\t10:00\tPROJ\tNo justificada',
  '\t13/10/2026\t11:30\tPROJ\tJustificada',
  '\t14/10/2026\t08:00\tCHATBOTS\tNo justificada',
  '05/10/2026\t11:30\tE.CLI\tRetard',
  '\t15/10/2026\t09:00\tE.SER\tNo justificada',
  '\t16/10/2026\t10:00\tCTR\tVaga',
  '\t15/12/2026\t08:00\tDesplegament d\'aplicacions web\tNo justificada',
  '\t15/12/2026\t09:00\t\tNo justificada',
  '\t14/12/2026\t10:00\tTUT\tNo justificada',
  '\t12/10/2026\t08:00\tIPO II\tNo justificada',
  '\t13/10/2026\t10:00\tPROJ\tNo justificada'
].join('\n');

const r = K.leer(LISTA, '2026-12-16');
const fmt = (f) => [f.fecha, f.hora || '-', f.etiqueta, f.retraso ? 'retraso' : f.vaga ? 'vaga' : 'falta', f.justificada ? 'J' : ''].join(' ').trim();
assert.deepStrictEqual(r.faltas.map(fmt), [
  '2026-10-05 11:30 E.CLI retraso',
  '2026-10-13 10:00 PROJ falta',
  '2026-10-13 11:30 PROJ falta J',
  '2026-10-14 08:00 CHATBOTS falta',
  '2026-10-15 09:00 E.SER falta',
  '2026-10-16 10:00 CTR vaga',
  '2026-12-15 08:00 DAW falta',
  '2026-12-15 09:00 DAW falta'
], 'cada fila con su hora; nombre largo → DAW; sin etiqueta → la del horario; repetida una vez; TUT fuera');
assert.deepStrictEqual(r.dudosas.map((d) => d.motivo), ['Ese día es festivo (Fiesta Nacional)'], 'el 12/10 es festivo: dudosa, no se cuenta');

// la cuenta A usa la etiqueta de iEduca; la B, el profe de esa hora
let x = C.resolver(r.faltas.find((f) => f.fecha === '2026-10-15'));
assert.deepStrictEqual(Object.keys(x.A), ['DSERVIDOR']);
x = C.resolver(r.faltas.find((f) => f.fecha === '2026-10-14'));
assert.deepStrictEqual(Object.keys(x.A), ['DCLIENT'], 'CHATBOTS en el 1r (0 h): como la hoja');

// sin hora: la etiqueta y el día dicen el profe
const sinHora = K.leer('16/10/2026 PROJ No justificada', '2026-12-16').faltas;
assert.deepStrictEqual(sinHora.map((f) => [f.etiqueta, f.hora, f.horas]), [['PROJ', undefined, 2]], 'sin hora: las del profe ese día');

// iEduca apunta a veces con la etiqueta del profe y no la del horario: DAW el viernes a las 8 (PROJ de Ermengol)
let v = K.leer('\t2/10/2026\t08:00\tDAW\tNo justificada\n\t2/10/2026\t09:00\tDAW\tNo justificada\n\t6/10/2026\t10:00\tE.CLI\tNo justificada', '2026-12-16');
assert.deepStrictEqual(v.faltas.map(fmt), ['2026-10-02 08:00 DAW falta', '2026-10-02 09:00 DAW falta']);
assert.deepStrictEqual(Object.keys(C.resolver(v.faltas[0]).A), ['Desplegament']);
assert.deepStrictEqual(v.dudosas.map((d) => d.motivo), ['Ese día no tienes E.CLI'], 'Álvaro no tiene clase el martes: dudosa');

// --- comparar con lo apuntado
const mias = [
  { id: 'a', fecha: '2026-10-13', hora: '10:00' },                      // también en iEduca
  { id: 'b', fecha: '2026-10-13', hora: '11:30' },                      // iEduca la tiene justificada
  { id: 'c', fecha: '2026-11-04', hora: '10:00' },                      // iEduca no la tiene
  { id: 'd', fecha: '2026-12-16', hora: '08:00' }                       // después de la lista: aún no está en iEduca
];
assert.deepStrictEqual(K.comparar(r.faltas, mias), { total: 8, nuevas: 6, justificar: 1, soloMias: 1, ultima: '2026-12-15' });
assert.ok(K.misma({ fecha: '2026-10-16', etiqueta: 'PROJ' }, { fecha: '2026-10-16', hora: '09:00' }), 'sin hora: mismo profe');

// --- aplicar: la lista sustituye a todo, menos lo apuntado después de su último día
const nuevas = K.aplicar(r.faltas, mias);
assert.strictEqual(nuevas.length, 9);
assert.ok(nuevas.some((f) => f.id === 'd'));
assert.ok(!nuevas.some((f) => f.id === 'c'));

assert.strictEqual(K.diasDesde('2026-11-10', '2026-12-16'), 36);
assert.strictEqual(K.diasDesde(null, '2026-12-16'), null);

console.log('simple-comprobar: todo correcto');
