/* NoVoy simple · Interfaz: pinta las pestañas y guarda las faltas en localStorage (clave nv.simple).
   El cálculo está en calculo.js. Mientras no haya faltas guardadas se enseñan unas de ejemplo,
   que no se guardan. Para probar otro día: ?hoy=AAAA-MM-DD en la dirección. */
(function () {
  'use strict';
  const D = window.NVDatos, C = window.NVCalculo, K = window.NVComprobar;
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
  let diaAbierto = null;     // día sin contestar desplegado en Hoy («Falté a…»)
  let simDia = null;         // día elegido en «Simular»
  let lectura = null;        // lista de iEduca leída y aún sin usar: { faltas, dudosas, resumen }
  let pegarAMano = false;    // el portapapeles no se pudo leer: se enseña el cuadro de texto
  let deshacer = null, temporizador = null;

  // estado: faltas, fui (horas a las que fue: 'AAAA-MM-DD HH:MM'), sinClase (días sin clase), ejemplo
  function cargar() {
    try {
      const d = JSON.parse(localStorage.getItem(CLAVE));
      if (d && Array.isArray(d.faltas)) return { faltas: d.faltas, fui: d.fui || [], sinClase: d.sinClase || [], comprobado: d.comprobado || null, ejemplo: false };
    } catch (e) { /* datos rotos: se empieza de cero */ }
    return { faltas: EJEMPLO.map(conId), fui: [], sinClase: [], comprobado: null, ejemplo: true };
  }
  function guardar() {
    try {
      if (estado.ejemplo) localStorage.removeItem(CLAVE); // el ejemplo nunca se guarda
      else localStorage.setItem(CLAVE, JSON.stringify({ v: 1, faltas: estado.faltas, fui: estado.fui, sinClase: estado.sinClase, comprobado: estado.comprobado }));
    } catch (e) { /* sin espacio o modo privado */ }
  }
  const copia = (e) => ({ faltas: e.faltas.map((f) => Object.assign({}, f)), fui: e.fui.slice(), sinClase: e.sinClase.slice(), comprobado: e.comprobado, ejemplo: e.ejemplo });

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
  const DIAS_L = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fechaCorta = (f) => DIAS[C.diaSemana(f) - 1] + ' ' + +f.slice(8, 10) + ' ' + MESES[+f.slice(5, 7) - 1];
  const fechaLarga = (f) => DIAS_L[C.diaSemana(f) - 1] + ' ' + +f.slice(8, 10) + ' de ' + MESES_L[+f.slice(5, 7) - 1];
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
    return ['hoy', 'modulos', 'comprobar'].includes(p) ? p : 'hoy';
  }
  function pintar() {
    const p = pestana();
    document.querySelectorAll('.pestanas a').forEach((a) => {
      if (a.dataset.pestana === p) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (p === 'modulos') pintarModulos();
    else if (p === 'hoy') pintarHoy();
    else pintarComprobar();
  }

  // --- Hoy
  const BANDERA = { verde: 'Puedes faltar', ambar: 'Mejor no', rojo: 'Hoy no' };
  const BANDERA_SIM = { verde: 'Puedes faltar', ambar: 'Mejor no', rojo: 'Ese día no' };

  function pintarHoy() {
    const f = hoy();
    let html = '<h1>Hoy <span class="fecha">' + fechaLarga(f) + '</span></h1>';
    if (estado.ejemplo) html += '<p class="ejemplo"><b>Faltas de ejemplo.</b> Se quitan al apuntar tu primer día.</p>';
    if (C.hayClase(f, estado.sinClase)) {
      html += semaforoHtml(f, BANDERA);
      html += diaHtml(f);
    } else {
      const p = C.proximaClase(f, estado.sinClase), fest = C.festivo(f);
      html += '<div class="semaforo nada"><b>Hoy no hay clase</b>' + (fest ? '<span>' + esc(fest) + '</span>' : '') +
        '<span>' + (p ? 'Próxima clase: ' + fechaLarga(p) : 'El curso ha terminado') + '</span></div>';
    }
    const dc = K.diasDesde(estado.comprobado, f);
    if (!estado.ejemplo && (dc === null || dc > 35)) {
      html += '<a class="recordatorio" href="#comprobar">' + (dc === null ? 'Aún no has comprobado con iEduca' : 'Hace ' + dc + ' días que no compruebas con iEduca') + ' →</a>';
    }
    const sin = C.diasSinContestar(f, estado.faltas, estado.fui, estado.sinClase);
    if (sin.length) html += '<h2>Sin contestar</h2>' + sin.map(preguntaHtml).join('');
    html += simularHtml(f);
    vista.innerHTML = html;
  }

  function semaforoHtml(fecha, textos) {
    const s = C.semaforo(fecha, estado.faltas, estado.fui);
    if (s.color === null) return '';
    if (!s.clases) return '<div class="semaforo hecho"><b>Hoy ya está apuntado</b></div>';
    const parcial = s.clases < C.clasesDia(fecha).reduce((a, c) => a + c.horas.length, 0);
    let sub = '';
    if (s.modulo) sub = esc(s.modulo) + (s.margen < 0 ? ': te pasarías ' + horas(arriba(-s.margen)) : ': te quedarían ' + horas(abajo(s.margen)));
    return '<div class="semaforo ' + s.color + '" role="status"><b>' + textos[s.color] + '</b>' +
      (sub ? '<span>' + sub + '</span>' : '') + (parcial ? '<span class="pequeno">si faltas a lo que queda</span>' : '') + '</div>';
  }

  const estados = (fecha, c) => c.horas.map((h) => C.estadoHora(fecha, h, estado.faltas, estado.fui));

  function diaHtml(fecha) {
    const clases = C.clasesDia(fecha);
    const quedan = C.pendientes(fecha, estado.faltas, estado.fui).length > 0;
    return (!quedan ? '' : '<button type="button" class="todo-dia" data-accion="todo" data-fecha="' + fecha + '">Falté todo el día</button>') +
      '<ul class="clases">' + clases.map((c) => tarjeta(fecha, c)).join('') + '</ul>';
  }

  /** Módulo al que cuenta sobre todo una clase y su margen ahora mismo. */
  function margenClase(fecha, c) {
    const b = D.horario.find((x) => x.dia === C.diaSemana(fecha) && x.hora === c.horas[0]);
    const frac = C.destinoA(fecha, b), m = Object.keys(frac).sort((x, y) => frac[y] - frac[x])[0];
    const r = m && C.resumen(estado.faltas, C.trimestre(fecha)).modulos.find((x) => x.modulo === m);
    if (!r) return '';
    return esc(m) + (r.margen < 0 ? ': te pasas ' + horas(arriba(-r.margen)) : ': te quedan ' + horas(abajo(r.margen)));
  }

  function tarjeta(fecha, c) {
    const est = estados(fecha, c);
    const datos = 'data-fecha="' + fecha + '" data-horas="' + c.horas.join(',') + '"';
    const cab = '<div class="clase-cab"><span class="clase-nombre">' + esc(c.etiqueta) + '</span><span class="suave pequeno">' +
      c.desde + '–' + c.hasta + (c.profe ? ' · ' + esc(c.profe) : '') + '</span></div>';
    let cuerpo;
    if (est.every((e) => e === null)) {
      cuerpo = '<div class="botones"><button type="button" class="fui" data-accion="fui" ' + datos + '>Fui</button>' +
        '<button type="button" class="falte" data-accion="falte" ' + datos + '>Falté</button></div>';
    } else if (est.every((e) => e === 'fui')) {
      cuerpo = '<div class="hecho-fila"><span class="ok">✓ Fui</span><span class="suave pequeno">' + margenClase(fecha, c) + '</span>' +
        '<button type="button" class="enlace" data-accion="limpiar" ' + datos + '>Cambiar</button></div>';
    } else {
      const tarde = est[0] === 'retraso';
      const faltasClase = estado.faltas.filter((f) => f.fecha === fecha && c.horas.includes(f.hora) && !f.retraso);
      const justif = faltasClase.length > 0 && faltasClase.every((f) => f.justificada);
      const chips = c.horas.length > 1 ? '<div class="chips" role="group" aria-label="Horas">' + c.horas.map((h, i) =>
        '<button type="button" data-accion="hora" data-fecha="' + fecha + '" data-hora="' + h + '" aria-pressed="' + (est[i] === 'falta' || est[i] === 'retraso') + '">' +
        h + (est[i] === 'retraso' ? ' · tarde' : est[i] === 'falta' ? ' · falté' : est[i] === 'fui' ? ' · fui' : '') + '</button>').join('') + '</div>' : '';
      cuerpo = '<div class="hecho-fila"><span class="mal">' + (tarde ? 'Llegué tarde' : 'Falté') + '</span>' +
        '<button type="button" class="enlace" data-accion="limpiar" ' + datos + '>Cambiar</button></div>' + chips +
        '<div class="opciones"><button type="button" data-accion="tarde" ' + datos + ' aria-pressed="' + tarde + '">Llegué tarde</button>' +
        (faltasClase.length ? '<button type="button" data-accion="justif" ' + datos + ' aria-pressed="' + justif + '">Tengo justificante</button>' : '') + '</div>';
    }
    return '<li class="clase">' + cab + cuerpo + '</li>';
  }

  function preguntaHtml(d) {
    const abiertoD = diaAbierto === d;
    return '<div class="pregunta"><p>El <b>' + fechaLarga(d) + '</b>, ¿fuiste a todo?</p>' +
      '<div class="botones"><button type="button" class="fui" data-accion="sitodo" data-fecha="' + d + '">Sí</button>' +
      '<button type="button" class="falte" data-accion="abrir" data-fecha="' + d + '" aria-expanded="' + abiertoD + '">Falté a…</button></div>' +
      (abiertoD ? diaHtml(d) : '') +
      '<button type="button" class="enlace" data-accion="sinclase" data-fecha="' + d + '">No hubo clase</button></div>';
  }

  function simularHtml(f) {
    const dias = C.diasClase(f, 15, estado.sinClase);
    if (!dias.length) return '';
    if (simDia && !dias.includes(simDia)) simDia = null;
    return '<h2>Simular</h2><p class="suave pequeno">¿Y si falto ese día entero? No se apunta nada.</p>' +
      '<div class="dias" role="group" aria-label="Días">' + dias.map((d) =>
        '<button type="button" data-accion="sim" data-fecha="' + d + '" aria-pressed="' + (simDia === d) + '"><small>' + DIAS[C.diaSemana(d) - 1] +
        '</small><b>' + +d.slice(8, 10) + '</b><small>' + MESES[+d.slice(5, 7) - 1] + '</small></button>').join('') + '</div>' +
      (simDia ? '<p class="sim-titulo">' + fechaLarga(simDia) + '</p>' + semaforoHtml(simDia, BANDERA_SIM) : '');
  }

  // --- toques: cada uno cambia horas de un día
  const quitarFui = (fecha, hs) => { estado.fui = estado.fui.filter((x) => !hs.some((h) => x === fecha + ' ' + h)); };
  const quitarFaltas = (fecha, hs) => { estado.faltas = estado.faltas.filter((f) => !(f.fecha === fecha && hs.includes(f.hora))); };
  function marcarFui(fecha, hs) {
    quitarFaltas(fecha, hs); quitarFui(fecha, hs);
    hs.forEach((h) => estado.fui.push(fecha + ' ' + h));
  }
  function marcarFalta(fecha, hs) {
    quitarFui(fecha, hs);
    hs.forEach((h) => {
      const f = estado.faltas.find((x) => x.fecha === fecha && x.hora === h);
      if (f) delete f.retraso; else estado.faltas.push(conId({ fecha, hora: h, origen: 'toque' }));
    });
  }
  const todasHoras = (fecha) => C.clasesDia(fecha).reduce((a, c) => a.concat(c.horas), []);

  const ACCIONES = {
    fui: (fecha, hs) => ['Apuntado: fui', () => marcarFui(fecha, hs)],
    falte: (fecha, hs) => ['Falta apuntada', () => marcarFalta(fecha, hs)],
    limpiar: (fecha, hs) => ['Sin contestar', () => { quitarFaltas(fecha, hs); quitarFui(fecha, hs); }],
    todo: (fecha) => ['Todo el día apuntado como falta', () => marcarFalta(fecha, todasHoras(fecha))],
    sitodo: (fecha) => ['Apuntado: fuiste a todo', () => marcarFui(fecha, C.pendientes(fecha, estado.faltas, estado.fui))],
    sinclase: (fecha) => ['Apuntado: no hubo clase', () => { estado.sinClase.push(fecha); }],
    hora: (fecha, hs, b) => {
      const h = b.dataset.hora, e = C.estadoHora(fecha, h, estado.faltas, estado.fui);
      return e === 'falta' || e === 'retraso' ? ['Las ' + h + ': fui', () => marcarFui(fecha, [h])] : ['Las ' + h + ': falté', () => marcarFalta(fecha, [h])];
    },
    tarde: (fecha, hs) => {
      if (C.estadoHora(fecha, hs[0], estado.faltas, estado.fui) === 'retraso') return ['Falta apuntada', () => marcarFalta(fecha, hs)];
      return ['Retraso apuntado', () => {
        marcarFui(fecha, hs.slice(1)); quitarFaltas(fecha, [hs[0]]); quitarFui(fecha, [hs[0]]);
        estado.faltas.push(conId({ fecha, hora: hs[0], retraso: true, origen: 'toque' }));
      }];
    },
    justif: (fecha, hs) => {
      const fs = () => estado.faltas.filter((f) => f.fecha === fecha && hs.includes(f.hora) && !f.retraso);
      const todas = fs().every((f) => f.justificada);
      return [todas ? 'Justificante quitado' : 'Con justificante', () => fs().forEach((f) => { f.justificada = !todas; })];
    }
  };

  // --- Comprobar
  function pintarComprobar() {
    const f = hoy(), dc = K.diasDesde(estado.comprobado, f);
    let html = '<h1>Comprobar</h1><p class="suave">' + (dc === null ? 'Aún no has comprobado con iEduca.' :
      dc === 0 ? 'Comprobado hoy.' : 'Comprobado hace ' + dc + (dc === 1 ? ' día.' : ' días.')) + '</p>';
    if (!lectura) {
      html += '<button type="button" class="pegar" data-accion-c="pegar">Pegar lista de iEduca</button>' +
        '<p class="suave pequeno">En iEduca, abre tus faltas, selecciona toda la lista y cópiala. Luego toca el botón.</p>';
      html += '<details' + (pegarAMano ? ' open' : '') + '><summary>Pegarla a mano</summary>' +
        '<textarea id="texto" rows="6" placeholder="Pega aquí la lista de iEduca"></textarea>' +
        '<button type="button" class="secundario" data-accion-c="leer">Leer</button></details>';
    } else {
      const r = lectura.resumen;
      if (!lectura.faltas.length) {
        html += '<div class="nota">No he encontrado faltas en lo que has pegado.' + (lectura.dudosas.length ? ' Hay ' + lectura.dudosas.length + ' líneas que no entiendo (abajo).' : '') + '</div>';
      } else {
        html += '<div class="resumen"><p><b>' + r.total + '</b> faltas en iEduca</p><p><b>' + r.nuevas + '</b> nuevas</p>' +
          '<p><b>' + r.justificar + '</b> que no tenías como justificadas</p><p><b>' + r.soloMias + '</b> que tenías y iEduca no tiene</p></div>' +
          '<p class="suave pequeno">Lo que has apuntado después del ' + fechaLarga(r.ultima) + ' se queda: iEduca aún no lo tiene.</p>' +
          '<button type="button" class="pegar" data-accion-c="usar">Usar la lista de iEduca</button>';
      }
      if (lectura.dudosas.length) {
        html += '<h2>No se cuentan (' + lectura.dudosas.length + ')</h2><ul class="dudosas">' + lectura.dudosas.map((d) =>
          '<li><b>' + esc(d.motivo) + '</b><small>' + esc(d.linea) + '</small></li>').join('') + '</ul>';
      }
      html += '<button type="button" class="secundario" data-accion-c="cancelar">Cancelar</button>';
    }
    html += '<details class="atajo"><summary>Atajo de iPhone: de iEduca a NoVoy en 3 toques</summary><ol>' +
      '<li>En la app <b>Atajos</b>, crea uno nuevo llamado «Pasar a NoVoy».</li>' +
      '<li>En sus ajustes, activa <b>Mostrar en hoja para compartir</b> y que reciba <b>páginas web de Safari</b>.</li>' +
      '<li>Añade la acción <b>Ejecutar JavaScript en página web</b> con: <code>completion(document.body.innerText)</code></li>' +
      '<li>Añade <b>Copiar al portapapeles</b>.</li>' +
      '<li>Añade <b>Abrir URL</b>: <code>' + esc(location.origin + location.pathname) + '#comprobar</code></li>' +
      '</ol><p class="suave pequeno">Uso: en iEduca (en Safari), Compartir → «Pasar a NoVoy» → «Pegar lista de iEduca». ' +
      'Si no sale ninguna falta, iEduca tiene la lista dentro de un marco: selecciona todo, copia y pega.</p></details>';
    vista.innerHTML = html;
  }

  function leerLista(texto) {
    const l = K.leer(texto, hoy());
    lectura = { faltas: l.faltas, dudosas: l.dudosas, resumen: K.comparar(l.faltas, estado.ejemplo ? [] : estado.faltas) };
    pegarAMano = false;
    pintar();
  }
  async function pegar() {
    try {
      const t = navigator.clipboard && await navigator.clipboard.readText();
      if (t && t.trim()) return leerLista(t);
      avisar('El portapapeles está vacío: copia la lista de iEduca', null);
    } catch (e) {
      avisar('No puedo leer el portapapeles: pégala a mano', null);
    }
    pegarAMano = true;
    pintar();
    const ta = document.getElementById('texto'); if (ta) ta.focus();
  }
  const ACCIONES_C = {
    pegar,
    leer: () => { const ta = document.getElementById('texto'); if (ta && ta.value.trim()) leerLista(ta.value); },
    cancelar: () => { lectura = null; pintar(); },
    usar: () => {
      const l = lectura; lectura = null;
      cambiar('Faltas cambiadas por las de iEduca', () => {
        estado.faltas = K.aplicar(l.faltas, estado.faltas).map((f) => (f.id ? f : conId(f)));
        estado.comprobado = hoy();
      }, true);
    }
  };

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

  // --- cambios con «Deshacer». real: el primer toque de verdad quita las faltas de ejemplo.
  function cambiar(texto, fn, real) {
    const antes = copia(estado);
    if (real && estado.ejemplo) {
      estado = { faltas: [], fui: [], sinClase: [], comprobado: null, ejemplo: false };
      texto += ' · ejemplo quitado';
    }
    fn();
    guardar();
    pintar();
    avisar(texto, () => { estado = antes; guardar(); pintar(); });
  }
  function avisar(texto, alDeshacer) {
    const el = document.getElementById('aviso');
    deshacer = alDeshacer;
    el.innerHTML = '<span>' + esc(texto) + '</span>' + (alDeshacer ? '<button type="button" data-deshacer>Deshacer</button>' : '');
    el.hidden = false;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { el.hidden = true; deshacer = null; }, 6000);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.accionC) { ACCIONES_C[b.dataset.accionC](); return; }
    const acc = b.dataset.accion;
    if (acc === 'abrir') { diaAbierto = diaAbierto === b.dataset.fecha ? null : b.dataset.fecha; pintar(); return; }
    if (acc === 'sim') { simDia = simDia === b.dataset.fecha ? null : b.dataset.fecha; pintar(); return; }
    if (acc && ACCIONES[acc]) {
      const fecha = b.dataset.fecha, hs = (b.dataset.horas || '').split(',').filter(Boolean);
      const [texto, fn] = ACCIONES[acc](fecha, hs, b);
      cambiar(texto, fn, true);
      return;
    }
    if (b.dataset.trimestre) { trimestreVisto = +b.dataset.trimestre; abierto = null; pintar(); return; }
    if (b.dataset.modulo) { abierto = abierto === b.dataset.modulo ? null : b.dataset.modulo; pintar(); return; }
    if (b.dataset.justificar) {
      const id = b.dataset.justificar, f = estado.faltas.find((x) => x.id === id);
      if (f) cambiar(f.justificada ? 'Justificante quitado' : 'Marcada como justificada', () => {
        const g = estado.faltas.find((x) => x.id === id); g.justificada = !g.justificada;
      });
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
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
