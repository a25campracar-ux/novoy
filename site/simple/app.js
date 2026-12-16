/* NoVoy simple · Interfaz: pinta las pestañas y guarda las faltas en localStorage (clave nv.simple).
   El cálculo está en calculo.js. Mientras no haya faltas guardadas se enseñan unas de ejemplo,
   que no se guardan. Para probar otro día: ?hoy=AAAA-MM-DD en la dirección. */
(function () {
  'use strict';
  const D = window.NVDatos, C = window.NVCalculo;
  const CLAVE = 'nv.simple';

  // --- faltas de ejemplo (inventadas, no son de nadie)
  const EJEMPLO = [
    { fecha: '2026-10-06', hora: '08:00' }, { fecha: '2026-10-06', hora: '09:00' },
    { fecha: '2026-10-14', hora: '08:00' },
    { fecha: '2026-10-20', hora: '10:00' },
    { fecha: '2026-10-23', hora: '10:00', vaga: true },
    { fecha: '2026-11-13', hora: '08:00' },
    { fecha: '2026-11-30', hora: '08:00' }, { fecha: '2026-11-30', hora: '09:00' },
    { fecha: '2026-11-30', hora: '11:30' },
    { fecha: '2026-12-02', hora: '10:00', justificada: true }, { fecha: '2026-12-02', hora: '11:30', justificada: true },
    { fecha: '2026-12-03', hora: '10:00', retraso: true },
    { fecha: '2026-12-09', hora: '10:00' }, { fecha: '2026-12-09', hora: '11:30' },
    { fecha: '2026-12-10', etiqueta: 'E.SER', horas: 1 },
    { fecha: '2026-12-11', hora: '10:00' },
    { fecha: '2026-12-15', hora: '08:00' }
  ];

  const nuevoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const conId = (f) => Object.assign({ id: nuevoId() }, f);

  // --- estado
  let estado = cargar();
  let trimestreVisto = null; // el que el usuario ha elegido; null = el actual
  let abierto = null;        // módulo desplegado en Módulos
  let deshacer = null, temporizador = null;

  function cargar() {
    try {
      const d = JSON.parse(localStorage.getItem(CLAVE));
      if (d && Array.isArray(d.faltas) && d.faltas.length) return { faltas: d.faltas, ejemplo: false };
    } catch (e) { /* datos rotos: se empieza de cero */ }
    return { faltas: EJEMPLO.map(conId), ejemplo: true };
  }
  function guardar() {
    if (estado.ejemplo) return; // el ejemplo nunca se guarda
    try { localStorage.setItem(CLAVE, JSON.stringify({ v: 1, faltas: estado.faltas })); } catch (e) { /* sin espacio o modo privado */ }
  }

  // --- fechas y números
  const pad = (n) => String(n).padStart(2, '0');
  function hoy() {
    const q = new URLSearchParams(location.search).get('hoy');
    if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) return q;
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  /** Trimestre de hoy; en vacaciones, el de la próxima semana con clase; después del curso, el 3r. */
  function trimestreActual() {
    const f = hoy(), t = C.trimestre(f);
    if (t) return t;
    const l = C.lunesDe(f), sig = D.lunes.find(([x, n]) => n && x >= l);
    return sig ? C.trimestreDe(sig[1]) : 3;
  }
  const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const fechaCorta = (f) => DIAS[C.diaSemana(f) - 1] + ' ' + +f.slice(8, 10) + ' ' + MESES[+f.slice(5, 7) - 1];
  const coma = (x) => String(x).replace('.', ',');
  // margen hacia abajo y faltas hacia arriba: el redondeo nunca da más margen del que hay
  const abajo = (x) => Math.floor(x * 10 + 1e-6) / 10;
  const arriba = (x) => Math.ceil(x * 10 - 1e-6) / 10;
  const horas = (x) => coma(+x.toFixed(1)) + ' h';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const NOMBRES = { DCLIENT: 'DCLIENT', CHATBOTS: 'CHATBOTS', Desplegament: 'Desplegament', DSERVIDOR: 'DSERVIDOR', CTR: 'CTR', PROJECTE: 'PROJECTE', 'IPO II': 'IPO II' };
  const ETIQUETA = { DCLIENT: 'E.CLI', DSERVIDOR: 'E.SER', Desplegament: 'DAW' };

  // --- pestañas
  const vista = document.getElementById('vista');
  function pestana() {
    const p = (location.hash || '').slice(1);
    return ['hoy', 'modulos', 'comprobar'].includes(p) ? p : 'modulos';
  }
  function pintar() {
    const p = pestana();
    document.querySelectorAll('.pestanas a').forEach((a) => {
      if (a.dataset.pestana === p) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (p === 'modulos') pintarModulos();
    else if (p === 'hoy') vista.innerHTML = '<h1>Hoy</h1><p class="pronto suave">El semáforo de hoy llega en el siguiente paso.</p>';
    else vista.innerHTML = '<h1>Comprobar</h1><p class="pronto suave">Pegar la lista de iEduca llega más adelante.</p>';
  }

  // --- Módulos
  function pintarModulos() {
    const actual = trimestreActual(), t = trimestreVisto || actual;
    const res = C.resumen(estado.faltas, t);
    let html = '<h1>Módulos</h1>';
    html += '<div class="trimestres" role="group" aria-label="Trimestre">' + [1, 2, 3].map((n) =>
      '<button type="button" data-trimestre="' + n + '" aria-pressed="' + (n === t) + '">' + ['1r', '2n', '3r'][n - 1] + ' trimestre' +
      (n === actual ? '<small>ahora</small>' : '') + '</button>').join('') + '</div>';
    if (estado.ejemplo) html += '<p class="ejemplo"><b>Faltas de ejemplo.</b> No son reales ni se guardan.</p>';
    html += '<ul class="modulos">' + res.modulos.map((m) => filaModulo(m, t)).join('') + '</ul>';
    const notas = [];
    if (res.sinModulo > 0) notas.push('<b>' + horas(arriba(res.sinModulo)) + ' sin módulo:</b> faltas en horas que la hoja no da a ningún módulo esa semana.');
    if (res.dudosas.length) notas.push('<b>' + res.dudosas.length + (res.dudosas.length === 1 ? ' falta no se cuenta' : ' faltas no se cuentan') + ':</b> ' + esc(res.dudosas[0].motivo) + '.');
    if (notas.length) html += '<div class="nota">' + notas.join('<br>') + '</div>';
    vista.innerHTML = html;
  }

  function filaModulo(m, t) {
    const color = C.color(m.margen, m.limite);
    const pasa = m.margen < 0;
    const quedan = pasa ? '<span class="quedan">te pasas <b>' + horas(arriba(-m.margen)) + '</b></span>'
      : '<span class="quedan">te quedan <b>' + horas(abajo(m.margen)) + '</b></span>';
    const ancho = Math.min(100, (m.faltas / m.limite) * 100);
    const marcas = [];
    if (m.aproximado) marcas.push('<span class="marca">aproximado</span>');
    if (m.puedeSerMenos) marcas.push('<span class="marca cuidado">puede ser menos</span>');
    const abiertoAqui = abierto === m.modulo;
    return '<li class="modulo ' + color + '">' +
      '<button type="button" class="fila" data-modulo="' + esc(m.modulo) + '" aria-expanded="' + abiertoAqui + '">' +
      '<span class="fila-arriba"><span class="nombre">' + esc(NOMBRES[m.modulo] || m.modulo) + '</span>' + quedan + '</span>' +
      '<span class="barra" aria-hidden="true"><i style="width:' + ancho.toFixed(1) + '%"></i></span>' +
      '<span class="fila-abajo"><span>llevas ' + coma(arriba(m.faltas)) + ' de ' + horas(abajo(m.limite)) + '</span>' +
      '<span class="pequeno">· ' + Math.round(m.porcentaje * 100) + ' % de ' + m.total + ' h</span>' + marcas.join('') + '</span>' +
      '</button>' + (abiertoAqui ? listaFaltas(m.modulo, t) : '') + '</li>';
  }

  function listaFaltas(modulo, t) {
    const filas = estado.faltas.map((f) => ({ f, r: C.resolver(f) }))
      .filter(({ r }) => r.trimestre === t && ((r.A[modulo] || 0) > 1e-9 || (r.B[modulo] || 0) > 1e-9))
      .sort((a, b) => (b.f.fecha + (b.f.hora || '')).localeCompare(a.f.fecha + (a.f.hora || '')));
    if (!filas.length) return '<p class="vacio">Sin faltas este trimestre.</p>';
    return '<ul class="faltas">' + filas.map(({ f, r }) => {
      const bloque = f.hora ? D.horario.find((b) => b.dia === C.diaSemana(f.fecha) && b.hora === f.hora) : null;
      const etiqueta = f.etiqueta || (bloque && bloque.etiqueta) || ETIQUETA[modulo] || '';
      const cuenta = Math.max(r.A[modulo] || 0, r.B[modulo] || 0);
      const detalle = [f.hora || 'sin hora', etiqueta, f.retraso ? 'retraso' : f.vaga ? 'vaga' : '', f.justificada ? 'justificada' : '']
        .filter(Boolean).join(' · ');
      return '<li><span class="que">' + fechaCorta(f.fecha) + ' · ' + horas(arriba(cuenta)) + '<small>' + esc(detalle) + '</small></span>' +
        '<button type="button" data-justificar="' + esc(f.id) + '">' + (f.justificada ? 'Quitar justif.' : 'Justificar') + '</button>' +
        '<button type="button" class="borrar" data-borrar="' + esc(f.id) + '">Borrar</button></li>';
    }).join('') + '</ul>';
  }

  // --- cambios con «Deshacer»
  function cambiar(texto, fn) {
    const antes = estado.faltas.map((f) => Object.assign({}, f));
    fn();
    guardar();
    pintar();
    avisar(texto, () => { estado.faltas = antes; guardar(); pintar(); });
  }
  function avisar(texto, alDeshacer) {
    const el = document.getElementById('aviso');
    deshacer = alDeshacer;
    el.innerHTML = '<span>' + esc(texto) + '</span><button type="button" data-deshacer>Deshacer</button>';
    el.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { el.hidden = true; deshacer = null; }, 6000);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.trimestre) { trimestreVisto = +b.dataset.trimestre; abierto = null; pintar(); return; }
    if (b.dataset.modulo) { abierto = abierto === b.dataset.modulo ? null : b.dataset.modulo; pintar(); return; }
    if (b.dataset.justificar) {
      const f = estado.faltas.find((x) => x.id === b.dataset.justificar);
      if (f) cambiar(f.justificada ? 'Justificante quitado' : 'Marcada como justificada', () => { f.justificada = !f.justificada; });
      return;
    }
    if (b.dataset.borrar) {
      const id = b.dataset.borrar;
      cambiar('Falta borrada', () => { estado.faltas = estado.faltas.filter((x) => x.id !== id); });
      return;
    }
    if (b.hasAttribute('data-deshacer') && deshacer) {
      const fn = deshacer; deshacer = null;
      document.getElementById('aviso').hidden = true;
      fn();
    }
  });
  window.addEventListener('hashchange', pintar);
  pintar();
})();
