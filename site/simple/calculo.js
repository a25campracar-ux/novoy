/* NoVoy simple · Cálculo puro, sin DOM: semana de una fecha, a qué módulos va una hora, totales,
   márgenes y semáforo. Usa datos.js. Pruebas en tests/simple-calculo.test.js.

   Una falta es un objeto { fecha: 'AAAA-MM-DD', hora?: 'HH:MM', etiqueta?: 'E.CLI'…, horas?: n,
   retraso?: true, justificada?: true, vaga?: true }. Las justificadas cuentan igual; la vaga no cuenta.
   Cada falta se cuenta dos veces:
   - A (iEduca y hoja tal cual): el módulo de la etiqueta (o la del horario, si no trae). PROJ → el
     reparto del autor (Pol: mitad CTR, mitad E.SER; Álvaro: E.CLI; Ermengol: DAW), salvo las semanas
     en que la hoja da a ese profe horas de PROJECTE, que siguen la hoja. Totales: la hoja.
   - B (hoja con semanas de proyecto): igual que el reparto por profe, pero en las semanas verdes
     todo va a PROJECTE (menos IPO II). Totales: la hoja con esas semanas pasadas a PROJECTE.
   Cada cuenta tiene sus totales; se enseña el margen más bajo de las dos. */
(function (root) {
  'use strict';
  const D = (typeof module !== 'undefined' && module.exports) ? require('./datos.js') : root.NVDatos;
  const R = D.reglas;

  // --- fechas (siempre 'AAAA-MM-DD', en UTC para que el huso no mueva el día)
  const ms = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  /** Día de la semana: 1 = lunes … 7 = domingo. */
  const diaSemana = (fecha) => ((new Date(ms(fecha)).getUTCDay() + 6) % 7) + 1;
  const lunesDe = (fecha) => iso(ms(fecha) - (diaSemana(fecha) - 1) * 864e5);

  const SEMANA = {}; D.lunes.forEach(([l, n]) => { SEMANA[l] = n; });
  const LUNES = {}; D.lunes.forEach(([l, n]) => { if (n) LUNES[n] = l; });

  /** Número de semana (1–33) según la tabla de lunes; null en vacaciones y fuera de curso. */
  function semana(fecha) {
    const n = SEMANA[lunesDe(fecha)];
    return n == null ? null : n;
  }
  /** Trimestre (1–3) de un número de semana; null si no tiene. */
  function trimestreDe(s) {
    const t = D.trimestres.find((x) => s >= x.desde && s <= x.hasta);
    return t ? t.n : null;
  }
  const trimestre = (fecha) => { const s = semana(fecha); return s ? trimestreDe(s) : null; };

  const FESTIVO = {}; D.festivos.forEach(([f, n]) => { FESTIVO[f] = n; });
  const festivo = (fecha) => FESTIVO[fecha] || null;

  /** Bloques de clase de un día (vacío en fin de semana, festivos, vacaciones y fuera de curso). */
  function bloquesDia(fecha) {
    if (!semana(fecha) || FESTIVO[fecha]) return [];
    const d = diaSemana(fecha);
    return D.horario.filter((b) => b.dia === d);
  }

  // --- reparto
  /** Horas de un profe en una semana según la hoja: { módulo: horas }, PROJECTE incluido. */
  function horasProfe(s, profe) {
    const out = {};
    (D.profes[profe] || []).forEach((m) => { const h = D.hoja[m][s - 1]; if (h) out[m] = h; });
    const p = (D.projectePorProfe[s] || {})[profe];
    if (p) out.PROJECTE = p;
    return out;
  }

  const esProyecto = (s) => D.semanasProyecto.includes(s);

  /** Reparto por profe según la hoja tal cual: fracciones que suman 1. {} si no va a ninguno. */
  function destinoHoja(fecha, bloque) {
    if (bloque.etiqueta === 'TUT') return {};
    if (bloque.etiqueta === D.IPO) return { [D.IPO]: 1 };
    const s = semana(fecha);
    if (!s || !bloque.profe) return {};
    const h = horasProfe(s, bloque.profe);
    const total = Object.values(h).reduce((a, b) => a + b, 0);
    const out = {};
    if (total) Object.keys(h).forEach((m) => { out[m] = h[m] / total; });
    return out;
  }

  /** Cuenta B: a qué módulos va una hora del bloque, en fracciones que suman 1. {} si no va a ninguno.
      En las semanas de proyecto, toda hora con profe va a PROJECTE (IPO II y TUT no cambian). */
  function destino(fecha, bloque) {
    const s = semana(fecha);
    if (s && esProyecto(s) && bloque.profe && bloque.etiqueta !== D.IPO && bloque.etiqueta !== 'TUT') return { PROJECTE: 1 };
    return destinoHoja(fecha, bloque);
  }

  /** Cuenta A: el módulo que dice la etiqueta. PROJ (o una etiqueta sin traducción) → reparto de la hoja.
      Si el módulo de la etiqueta tiene 0 h en ese trimestre (CHATBOTS en el 1r), también como B:
      esa hora no puede contar para un módulo que no existe todavía. */
  function destinoA(fecha, bloque, etiqueta) {
    const e = etiqueta || bloque.etiqueta;
    if (e === 'TUT') return {};
    const t = trimestre(fecha), s = semana(fecha);
    if (e === 'PROJ') {
      // la hoja da horas de PROJECTE a ese profe esa semana (semanas 10, 17, 18 y las azules): se sigue la hoja
      const reparto = D.projReparto[bloque.profe];
      if (!s || !reparto || (D.projectePorProfe[s] || {})[bloque.profe]) return destinoHoja(fecha, bloque);
      // un módulo sin horas en el trimestre no puede recibir la falta: su parte va como en la hoja
      const out = {}, hoja = destinoHoja(fecha, bloque);
      Object.keys(reparto).forEach((m) => {
        const add = totales(t)[m] ? { [m]: 1 } : hoja;
        Object.keys(add).forEach((k) => { out[k] = (out[k] || 0) + add[k] * reparto[m]; });
      });
      return out;
    }
    const m = D.etiquetas[e];
    if (!m) return destinoHoja(fecha, bloque);
    if (m !== D.IPO && t && !totales(t)[m]) return destinoHoja(fecha, bloque);
    return { [m]: 1 };
  }

  const escala = (frac, h) => { const o = {}; Object.keys(frac).forEach((m) => { o[m] = frac[m] * h; }); return o; };

  /** Lleva una falta a horas por módulo con las dos cuentas.
      → { fecha, semana, trimestre, horas, A: {módulo: h}, B: {módulo: h}, sinModulo: h, dudosa?: motivo } */
  function resolver(f) {
    const s = semana(f.fecha), out = { fecha: f.fecha, semana: s, trimestre: s ? trimestreDe(s) : null, horas: 0, A: {}, B: {}, sinModulo: 0 };
    if (!s) { out.dudosa = 'Sin clase ese día (vacaciones o fuera de curso)'; return out; }
    const dia = diaSemana(f.fecha);
    let bloque, horas;
    if (f.hora) {
      bloque = D.horario.find((b) => b.dia === dia && b.hora === f.hora);
      if (!bloque) { out.dudosa = 'No hay clase ese día a esa hora'; return out; }
      horas = f.horas || 1;
    } else {
      const e = f.etiqueta;
      if (!e) { out.dudosa = 'Sin hora ni módulo'; return out; }
      if (e === 'TUT') return out;
      const profe = e === D.IPO ? 'Carles' : e === 'PROJ' ? D.profeProjPorDia[dia] : D.profePorEtiqueta[e];
      if (!profe) { out.dudosa = 'No sé de qué profe es «' + e + '» ese día'; return out; }
      const delProfe = D.horario.filter((b) => b.dia === dia && b.profe === profe);
      const mismas = delProfe.filter((b) => b.etiqueta === e);
      bloque = mismas[0] || delProfe[0] || { dia, hora: null, etiqueta: e, profe };
      // sin horas en la lista: las de ese profe ese día (lo seguro)
      horas = f.horas || (mismas.length || delProfe.length || 1);
    }
    if (f.vaga && !R.vagaCuenta) { out.vaga = true; return out; } // apuntada, pero no suma
    if (f.retraso) horas = 1 / R.retrasosPorHora;
    out.horas = horas;
    out.B = escala(destino(f.fecha, bloque), horas);
    out.A = escala(destinoA(f.fecha, bloque, f.etiqueta), horas);
    if (bloque.etiqueta !== 'TUT' && !Object.keys(out.B).length) out.sinModulo = horas;
    return out;
  }

  // --- totales y márgenes
  const CACHE = {};
  /** Horas de cada módulo en el trimestre. Cuenta 'A': suma de la hoja tal cual. Cuenta 'B': las horas
      de las semanas de proyecto pasan a PROJECTE. IPO II = 2 h × semanas con número, en las dos. */
  function totales(t, cuenta) {
    const k = t + (cuenta || 'A');
    if (CACHE[k]) return CACHE[k];
    const tr = D.trimestres.find((x) => x.n === t), out = {};
    D.modulos.forEach((m) => { out[m] = 0; });
    for (let s = tr.desde; s <= tr.hasta; s++) {
      D.modulos.forEach((m) => {
        const h = D.hoja[m][s - 1];
        out[cuenta === 'B' && esProyecto(s) ? 'PROJECTE' : m] += h;
      });
    }
    out[D.IPO] = R.ipoHorasSemana * (tr.hasta - tr.desde + 1);
    return (CACHE[k] = out);
  }

  /** Estado de cada módulo del trimestre t con una lista de faltas, del más justo al menos.
      Los módulos con 0 h en el trimestre no salen. */
  function resumen(faltas, t) {
    const totA = totales(t, 'A'), totB = totales(t, 'B'), A = {}, B = {};
    let sinModulo = 0;
    const dudosas = [];
    (faltas || []).forEach((f) => {
      const r = resolver(f);
      if (r.dudosa) { if (!r.trimestre || r.trimestre === t) dudosas.push({ falta: f, motivo: r.dudosa }); return; }
      if (r.trimestre !== t) return;
      Object.keys(r.A).forEach((m) => { A[m] = (A[m] || 0) + r.A[m]; });
      Object.keys(r.B).forEach((m) => { B[m] = (B[m] || 0) + r.B[m]; });
      sinModulo += r.sinModulo;
    });
    // una cuenta en la que el módulo tiene 0 h en el trimestre no se usa para ese módulo
    const cuenta = (m, total, faltas) => {
      if (!total) return null;
      const limite = total * R.limite, colchon = m === D.IPO ? R.ipoColchon : 0;
      return { total, limite, faltas, margen: limite - faltas - colchon };
    };
    const modulos = Object.keys(totA).filter((m) => totA[m] > 0 || totB[m] > 0).map((m) => {
      const a = cuenta(m, totA[m], A[m] || 0), b = cuenta(m, totB[m], B[m] || 0);
      const peor = !b || (a && a.margen <= b.margen) ? a : b;
      return {
        modulo: m, total: peor.total, limite: peor.limite, faltas: peor.faltas, margen: peor.margen,
        cuenta: peor === a ? 'A' : 'B',
        faltasA: A[m] || 0, faltasB: B[m] || 0,
        margenA: a ? a.margen : null, margenB: b ? b.margen : null,
        totalA: totA[m], totalB: totB[m],
        puedeSerMenos: !!(a && b) && Math.abs((A[m] || 0) - (B[m] || 0)) > R.avisoDiferencia,
        aproximado: m === D.IPO,
        porcentaje: peor.faltas / peor.total
      };
    }).sort((x, y) => x.margen - y.margen || x.modulo.localeCompare(y.modulo));
    return { trimestre: t, modulos, sinModulo, dudosas };
  }

  /** Color de un margen: rojo por debajo de 0; ámbar en el 25 % del límite o menos (mínimo 1 h). */
  function color(margen, limite) {
    if (margen < -1e-9) return 'rojo';
    if (margen <= Math.max(limite * R.limite, R.ambarMinimo) + 1e-9) return 'ambar';
    return 'verde';
  }

  // --- días y clases
  const sumaDias = (fecha, n) => iso(ms(fecha) + n * 864e5);
  const finHora = (h) => { const m = +h.slice(0, 2) * 60 + +h.slice(3) + 60; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const cuentaBloque = (b) => b.etiqueta !== 'TUT';

  /** ¿Hay clase que cuente ese día? sinClase: días que el alumno ha dicho que no hubo clase. */
  const hayClase = (fecha, sinClase) => !(sinClase || []).includes(fecha) && bloquesDia(fecha).some(cuentaBloque);

  /** Clases de un día que cuentan (sin TUT), juntando las horas seguidas de la misma etiqueta y profe.
      → [{ etiqueta, profe, horas: ['08:00', '09:00'], desde, hasta }] */
  function clasesDia(fecha) {
    const out = [];
    bloquesDia(fecha).filter(cuentaBloque).forEach((b) => {
      const u = out[out.length - 1];
      if (u && u.etiqueta === b.etiqueta && u.profe === b.profe) { u.horas.push(b.hora); u.hasta = finHora(b.hora); }
      else out.push({ etiqueta: b.etiqueta, profe: b.profe, horas: [b.hora], desde: b.hora, hasta: finHora(b.hora) });
    });
    return out;
  }

  /** Profe de una falta sin hora, por su etiqueta y el día. */
  function profeDeFalta(f) {
    if (f.etiqueta === D.IPO) return 'Carles';
    return f.etiqueta === 'PROJ' ? D.profeProjPorDia[diaSemana(f.fecha)] : D.profePorEtiqueta[f.etiqueta];
  }
  /** ¿La falta f es de la hora del bloque b de ese día? (sin hora: todas las del mismo profe) */
  const cubre = (f, fecha, b) => f.fecha === fecha && (f.hora ? f.hora === b.hora : profeDeFalta(f) === b.profe);

  /** Cómo está apuntada una hora: 'falta', 'retraso', 'fui' o null si no se ha contestado.
      fui: lista de 'AAAA-MM-DD HH:MM' de las horas a las que fue. */
  function estadoHora(fecha, hora, faltas, fui) {
    const b = D.horario.find((x) => x.dia === diaSemana(fecha) && x.hora === hora);
    const f = b && (faltas || []).find((x) => cubre(x, fecha, b));
    if (f) return f.retraso ? 'retraso' : 'falta';
    return (fui || []).includes(fecha + ' ' + hora) ? 'fui' : null;
  }
  /** Horas de un día que cuentan y aún no están apuntadas. */
  const pendientes = (fecha, faltas, fui) => bloquesDia(fecha).filter((b) => cuentaBloque(b) && !estadoHora(fecha, b.hora, faltas, fui)).map((b) => b.hora);

  /** Los n días con clase siguientes a fecha (sin contarla). */
  function diasClase(fecha, n, sinClase) {
    const out = [], fin = D.lunes[D.lunes.length - 1][0];
    for (let d = sumaDias(fecha, 1); out.length < n && d <= sumaDias(fin, 6); d = sumaDias(d, 1)) if (hayClase(d, sinClase)) out.push(d);
    return out;
  }
  const proximaClase = (fecha, sinClase) => diasClase(fecha, 1, sinClase)[0] || null;

  /** Días con clase de la última semana (los 7 días antes de hoy) con horas sin contestar.
      Si en esos 7 días no hubo clase (vacaciones), los de la última semana con clase. */
  function diasSinContestar(hoy, faltas, fui, sinClase) {
    let dias = [];
    for (let i = 7; i >= 1; i--) { const d = sumaDias(hoy, -i); if (hayClase(d, sinClase)) dias.push(d); }
    if (!dias.length) {
      const l = D.lunes.filter(([x, n]) => n && x < lunesDe(hoy)).pop();
      if (l) for (let i = 0; i < 5; i++) { const d = sumaDias(l[0], i); if (d < hoy && hayClase(d, sinClase)) dias.push(d); }
    }
    return dias.filter((d) => pendientes(d, faltas, fui).length);
  }

  /** ¿Puedo faltar este día? Suma las clases del día que aún no estén apuntadas (ni como falta ni
      como «fui») y mira cómo quedan los módulos que tocan ese día.
      → { color, modulo, margen, clases, filas } o { color: null, motivo } si ese día no hay clase. */
  function semaforo(fecha, faltas, fui) {
    const t = trimestre(fecha);
    const bs = bloquesDia(fecha).filter(cuentaBloque);
    if (!t || !bs.length) return { color: null, motivo: festivo(fecha) || 'Ese día no hay clase' };
    const libres = bs.filter((b) => !estadoHora(fecha, b.hora, faltas, fui));
    const antes = resumen(faltas, t), despues = resumen((faltas || []).concat(libres.map((b) => ({ fecha, hora: b.hora }))), t);
    const filas = despues.modulos.filter((d) => {
      const a = antes.modulos.find((x) => x.modulo === d.modulo);
      return d.faltasA - a.faltasA > 1e-9 || d.faltasB - a.faltasB > 1e-9;
    }).map((d) => Object.assign({}, d, { color: color(d.margen, d.limite) }));
    if (!filas.length) return { color: 'verde', modulo: null, margen: null, clases: libres.length, filas };
    const peor = filas[0]; // resumen ya ordena del más justo al menos
    const orden = { rojo: 2, ambar: 1, verde: 0 };
    const c = filas.reduce((a, f) => (orden[f.color] > orden[a] ? f.color : a), 'verde');
    return { color: c, modulo: peor.modulo, margen: peor.margen, clases: libres.length, filas };
  }

  const api = { diaSemana, lunesDe, sumaDias, festivo, profeDeFalta, hayClase, clasesDia, estadoHora, pendientes, diasClase, proximaClase, diasSinContestar, semana, trimestre, trimestreDe, bloquesDia, horasProfe, esProyecto, destinoHoja, destino, destinoA, resolver, totales, resumen, color, semaforo };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NVCalculo = api;
})(this);
