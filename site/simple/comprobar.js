/* NoVoy simple · Comprobar con iEduca: lee la lista pegada con el lector de la v2 (site/v2/importar.js),
   línea a línea, la compara con lo apuntado y prepara la sustitución. Sin DOM: tests/simple-comprobar.test.js.
   Cada fila de iEduca trae fecha, hora, etiqueta y estado: la falta se guarda con su hora (si cae en una
   clase del horario) y la etiqueta de iEduca, que es lo que usa la cuenta A. */
(function (root) {
  'use strict';
  const enNode = typeof module !== 'undefined' && module.exports;
  const D = enNode ? require('./datos.js') : root.NVDatos;
  const C = enNode ? require('./calculo.js') : root.NVCalculo;
  const I = enNode ? require('../v2/importar.js') : root.NVImportar;

  const ETIQUETAS = ['E.CLI', 'E.SER', 'DAW', 'CTR', 'CHATBOTS', 'IPO II', 'PROJ'];
  // por si iEduca escribe el nombre largo en vez del código
  const ALIAS = {
    'E.CLI': ['DCLIENT', 'entorn client', 'entorno cliente', 'entorno de cliente', 'entorn de client'],
    'E.SER': ['DSERVIDOR', 'entorn servidor', 'entorno servidor', 'entorno de servidor', 'entorn de servidor'],
    'DAW': ['Desplegament', 'Despliegue', 'desplegament d aplicacions', 'despliegue de aplicaciones'],
    'IPO II': ['IPO 2', 'IPOII', 'itinerari personal', 'itinerario personal'],
    'PROJ': ['PROJECTE', 'Proyecto', 'Projecte intermodular', 'Proyecto intermodular'],
    'CTR': [], 'CHATBOTS': ['Chatbot']
  };
  const pad = (n) => String(n).padStart(2, '0');
  const ultimoDia = C.sumaDias(D.lunes[D.lunes.length - 1][0], 4);

  /** Clase del horario que empieza o está en curso a esa hora (minutos desde las 0:00). */
  function bloqueA(fecha, min) {
    const d = C.diaSemana(fecha);
    return D.horario.find((b) => {
      if (b.dia !== d) return false;
      const a = +b.hora.slice(0, 2) * 60 + +b.hora.slice(3);
      return min >= a && min < a + 60;
    }) || null;
  }

  /** Lee el texto pegado. → { faltas: [{ fecha, hora?, etiqueta, horas?, retraso?, justificada?, vaga? }], dudosas: [{ linea, motivo }] } */
  function leer(texto, hoy) {
    const opts = {
      curso: { inicio: D.lunes[0][0], fin: ultimoDia }, hoy: hoy || ultimoDia,
      subs: ETIQUETAS, alias: (s) => ALIAS[s] || [],
      // horas de esa etiqueta ese día; si no las hay, las del profe de la etiqueta (iEduca a veces pone DAW
      // en el PROJ de Ermengol del viernes): solo es dudosa si ese profe no tiene clase ese día
      horasDia: (fecha, e) => {
        const bs = C.bloquesDia(fecha), mismas = bs.filter((b) => b.etiqueta === e).length;
        if (mismas || e === 'IPO II') return mismas;
        const p = C.profeDeFalta({ fecha, etiqueta: e });
        return p ? bs.filter((b) => b.profe === p).length : 0;
      }
    };
    const faltas = [], dudosas = [], vistas = new Set();
    String(texto || '').split(/\r?\n/).forEach((linea) => {
      if (!linea.trim()) return;
      let r = I.leer(linea, opts);
      const min = I.horaInicio(linea);
      // sin etiqueta reconocible pero con fecha y hora: la del horario a esa hora
      if (!r.faltas.length && r.dudosas.length && r.dudosas[0].motivo === 'No sé de qué asignatura es' && min != null) {
        const f = I.fecha(linea, opts.curso), b = f && bloqueA(f.iso, min);
        if (b && b.etiqueta !== 'TUT') r = I.leer(linea + ' ' + b.etiqueta, opts);
      }
      r.dudosas.forEach((d) => {
        const f = I.fecha(linea, opts.curso), fest = f && C.festivo(f.iso);
        dudosas.push({ linea: linea.trim(), motivo: fest ? 'Ese día es festivo (' + fest + ')' : d.motivo });
      });
      r.faltas.forEach((x) => {
        const f = { fecha: x.date, etiqueta: x.subject, origen: 'ieduca' };
        const b = min != null ? bloqueA(x.date, min) : null;
        if (b && b.etiqueta !== 'TUT') f.hora = b.hora;
        else if (x.type !== 'retraso') f.horas = x.hours;
        if (x.type === 'retraso') f.retraso = true;
        if (x.justified) f.justificada = true;
        if (x.vaga) f.vaga = true;
        const k = [f.fecha, f.hora || f.etiqueta, f.retraso ? 'r' : 'f'].join('|');
        if (vistas.has(k)) return; // la misma fila pegada dos veces
        vistas.add(k);
        faltas.push(f);
      });
    });
    faltas.sort((a, b) => (a.fecha + (a.hora || '')).localeCompare(b.fecha + (b.hora || '')));
    return { faltas, dudosas };
  }

  /** Profe de una falta: el de su hora en el horario o, sin hora, el de su etiqueta ese día. */
  function profe(f) {
    if (f.hora) { const b = D.horario.find((x) => x.dia === C.diaSemana(f.fecha) && x.hora === f.hora); return b ? b.profe : null; }
    return C.profeDeFalta(f);
  }
  /** ¿Son la misma falta? Misma fecha y misma hora; si a una le falta la hora, mismo profe. */
  const misma = (a, b) => a.fecha === b.fecha && (a.hora && b.hora ? a.hora === b.hora : profe(a) === profe(b));

  /** Compara la lista de iEduca con lo apuntado. Lo apuntado después del último día de la lista no se
      cuenta como «que iEduca no tiene»: los profes tardan en pasar lista. */
  function comparar(lista, mias) {
    const ultima = lista.reduce((m, f) => (f.fecha > m ? f.fecha : m), '');
    const nuevas = lista.filter((f) => !mias.some((g) => misma(f, g)));
    const justificar = lista.filter((f) => f.justificada && mias.some((g) => misma(f, g) && !g.justificada));
    const soloMias = mias.filter((g) => g.fecha <= ultima && !lista.some((f) => misma(f, g)));
    return { total: lista.length, nuevas: nuevas.length, justificar: justificar.length, soloMias: soloMias.length, ultima };
  }

  /** Sustituye las faltas por las de la lista; se quedan las apuntadas después del último día de la lista. */
  function aplicar(lista, mias) {
    const ultima = lista.reduce((m, f) => (f.fecha > m ? f.fecha : m), '');
    return lista.map((f) => Object.assign({}, f)).concat(mias.filter((g) => g.fecha > ultima));
  }

  /** Días desde la última comprobación (null si nunca). */
  const diasDesde = (fecha, hoy) => (fecha ? Math.round((Date.parse(hoy) - Date.parse(fecha)) / 864e5) : null);

  const api = { leer, comparar, aplicar, diasDesde, misma, ETIQUETAS };
  if (enNode) module.exports = api; else root.NVComprobar = api;
})(this);
