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
    document.querySelectorAll('nav a').forEach((a) => {
      if (a.dataset.pestana === p) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (p === 'modulos') pintarModulos();
    else if (p === 'hoy') pintarHoy();
    else pintarComprobar();
  }

  // --- semáforo con cara (el mismo de la v1)
  const PAL = {
    verde: { a: '#B8F7DC', b: '#34D399', c: '#0E9F68', halo: '#2FE59B' },
    amarillo: { a: '#FFE9A6', b: '#F7BC3F', c: '#CF8508', halo: '#FFC948' },
    rojo: { a: '#FFB8B8', b: '#F06464', c: '#B92D2D', halo: '#FF6B6B' }
  };
  function mascot(st) {
    const P = PAL[st], idx = { rojo: 0, amarillo: 1, verde: 2 }[st], CY = [42, 100, 158], cy = CY[idx], X = 80;
    const arm = (side) => {
      const m = side === 'l' ? 1 : -1, sx = 34, sy = 104, ex = { verde: 10, amarillo: 12, rojo: 24 }[st], ey = { verde: 66, amarillo: 112, rojo: 56 }[st];
      const px = (x) => (m === 1 ? x : 160 - x);
      return '<g class="m-arm ' + side + '" style="transform-origin:' + px(sx) + 'px ' + sy + 'px"><path d="M' + px(sx) + ' ' + sy + 'Q' + px(14) + ' ' + (sy + 6) + ' ' + px(ex) + ' ' + (ey + 8) + '" stroke="#334155" stroke-width="5" stroke-linecap="round" fill="none"/>' +
        '<g transform="translate(' + px(ex) + ' ' + ey + ')"><circle cx="-3.6" cy="-8" r="3.4" fill="#fff" stroke="#CBD5E1" stroke-width="1.2"/><circle cx="3.6" cy="-8" r="3.4" fill="#fff" stroke="#CBD5E1" stroke-width="1.2"/><circle r="9.6" fill="#fff" stroke="#CBD5E1" stroke-width="1.4"/></g></g>';
    };
    const lamps = CY.map((y, i) => {
      const on = i === idx, hood = (sx) => '<path d="M' + (sx < 80 ? 34 : 126) + ' ' + (y - 23) + 'l' + (sx < 80 ? -12 : 12) + ' 5v36l' + (sx < 80 ? 12 : -12) + '-5z" fill="#2B3748"/>' + (on ? '<path d="M' + (sx < 80 ? 34 : 126) + ' ' + (y - 23) + 'l' + (sx < 80 ? -12 : 12) + ' 5v36l' + (sx < 80 ? 12 : -12) + '-5z" fill="' + P.b + '" opacity=".32"/>' : '');
      return hood(0) + hood(160) + '<circle cx="' + X + '" cy="' + y + '" r="33" fill="#111827"/>' +
        (on ? '<circle class="m-halo" cx="' + X + '" cy="' + y + '" r="38" fill="' + P.halo + '" filter="url(#b-' + st + ')"/><circle cx="' + X + '" cy="' + y + '" r="28.5" fill="url(#g-' + st + ')"/><ellipse cx="' + (X - 9) + '" cy="' + (y - 14) + '" rx="9" ry="4.4" fill="#fff" opacity=".38" transform="rotate(-24 ' + (X - 9) + ' ' + (y - 14) + ')"/>'
          : '<circle cx="' + X + '" cy="' + y + '" r="28.5" fill="#2A3647"/><ellipse cx="' + (X - 9) + '" cy="' + (y - 14) + '" rx="8" ry="3.6" fill="#fff" opacity=".07" transform="rotate(-24 ' + (X - 9) + ' ' + (y - 14) + ')"/>');
    }).join('');
    const eye = (x) => '<g transform="translate(' + x + ' 0)"><g class="eye"><ellipse rx="5.8" ry="9.4" fill="#0B0F14"/><path d="M-3.7-5.6q-1.6 4.2-.2 8.6 1.8-1.2 2.4-3.6l-1.8-.2 1.9-1.1q-.3-2.1-2.3-3.7z" fill="#fff"/></g>' +
            '</g>';
    const brows = st === 'amarillo' ? '<path d="M-17-17q5-4 9-1.5" stroke="#0B0F14" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M6-19q5-3.4 10 1.2" stroke="#0B0F14" stroke-width="2" stroke-linecap="round" fill="none"/>' :
      st === 'rojo' ? '<path d="M-17-14l11-4M17-14l-11-4" stroke="#0B0F14" stroke-width="2.4" stroke-linecap="round"/>' : '';
    const lines = st === 'amarillo' ? '<g class="m-lines" stroke="#0B0F14" stroke-width="1.5" stroke-linecap="round" fill="none"><path d="M-22 -2q-2 5 0 10M-26 1q-1.6 4 0 7"/><path d="M22 -2q2 5 0 10M26 1q1.6 4 0 7"/></g>' : '';
    return '<svg class="mascot m-' + st + '" viewBox="0 0 160 244" role="img" aria-label="Semáforo en ' + { verde: 'verde', amarillo: 'ámbar', rojo: 'rojo' }[st] + '">' +
      '<defs><radialGradient id="g-' + st + '" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="' + P.a + '"/><stop offset=".55" stop-color="' + P.b + '"/><stop offset="1" stop-color="' + P.c + '"/></radialGradient><filter id="b-' + st + '" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter></defs>' +
      '<g class="m-body">' + arm('l') + arm('r') + '<ellipse cx="80" cy="232" rx="42" ry="8" fill="#1F2937"/><rect x="73" y="190" width="14" height="42" rx="4" fill="#334155"/>' +
      '<rect x="34" y="6" width="92" height="188" rx="28" fill="#1F2937" stroke="#0F172A" stroke-width="2.5"/>' + lamps +
      '<g transform="translate(' + X + ' ' + cy + ') scale(1.3)"><g class="m-eyes">' + eye(-10.5) + eye(10.5) + brows + lines + '</g></g></g></svg>';
  }
  const tono = (c) => (c === 'ambar' ? 'amarillo' : c);
  const TRIM = ['1r trimestre', '2n trimestre', '3r trimestre'];
  const mayus = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function cabecera(f, t) {
    return '<div class="top"><span class="date">' + mayus(fechaLarga(f)) + '</span>' + (t ? '<span class="chip">' + TRIM[t - 1] + '</span>' : '') + '</div>';
  }
  function veredicto(color, titulo, texto, mini) {
    return '<div class="verdict ' + (mini ? 'mini ' : '') + color + '" role="status">' + (mini ? '' : mascot(color)) +
      '<div>' + (mini ? '' : '<span class="who">NoVoy dice</span>') + '<b>' + titulo + '</b>' + (texto ? '<p>' + texto + '</p>' : '') + '</div></div>';
  }
  const ejemploHtml = () => '<div class="card soft"><b>Faltas de ejemplo.</b> <span class="muted">Se borran al apuntar tu primer día.</span></div>';

  // --- Hoy
  const BANDERA = { verde: 'Puedes faltar', ambar: 'Mejor no', rojo: 'Hoy no' };
  const BANDERA_SIM = { verde: 'Puedes faltar', ambar: 'Mejor no', rojo: 'Ese día no' };

  function pintarHoy() {
    const f = hoy();
    let html = cabecera(f, trimestreActual());
    if (C.hayClase(f, estado.sinClase)) {
      html += semaforoHtml(f, BANDERA);
      if (estado.ejemplo) html += ejemploHtml();
      html += '<h2>Clases de hoy</h2>' + diaHtml(f);
    } else {
      const p = C.proximaClase(f, estado.sinClase), fest = C.festivo(f);
      html += veredicto('verde', 'Día libre', (fest ? esc(fest) + '. ' : '') + (p ? 'Vuelves el ' + fechaLarga(p) + '.' : 'El curso ha terminado.'));
      if (estado.ejemplo) html += ejemploHtml();
    }
    const dc = K.diasDesde(estado.comprobado, f);
    if (!estado.ejemplo && (dc === null || dc > 35)) {
      html += '<a class="card warn row" href="#comprobar" style="text-decoration:none;color:inherit"><span class="grow"><b>Compara con iEduca</b><br><span class="muted">' +
        (dc === null ? 'Aún no lo has hecho' : 'Hace ' + dc + ' días') + '</span></span><span aria-hidden="true">→</span></a>';
    }
    const sin = C.diasSinContestar(f, estado.faltas, estado.fui, estado.sinClase);
    if (sin.length) html += '<h2>Sin contestar</h2>' + sin.map(preguntaHtml).join('');
    html += simularHtml(f);
    vista.innerHTML = html;
  }

  function semaforoHtml(fecha, textos, mini) {
    const s = C.semaforo(fecha, estado.faltas, estado.fui);
    if (s.color === null) return '';
    if (!s.clases) return veredicto('verde', 'Apuntado', 'Ya has contestado todas las clases.', mini);
    const parcial = s.clases < C.clasesDia(fecha).reduce((a, c) => a + c.horas.length, 0);
    let sub = '';
    if (s.modulo) sub = '<strong>' + esc(s.modulo) + '</strong>: ' + (s.margen < 0 ? 'te pasarías ' + horas(arriba(-s.margen)) : 'te quedarían ' + horas(abajo(s.margen)));
    if (parcial) sub += ' si faltas a lo que queda';
    return veredicto(tono(s.color), textos[s.color], sub, mini);
  }

  const estados = (fecha, c) => c.horas.map((h) => C.estadoHora(fecha, h, estado.faltas, estado.fui));

  function diaHtml(fecha) {
    const quedan = C.pendientes(fecha, estado.faltas, estado.fui).length > 0;
    return C.clasesDia(fecha).map((c) => tarjeta(fecha, c)).join('') +
      (quedan ? '<button type="button" class="btn wide all-day" data-accion="todo" data-fecha="' + fecha + '">Falté todo el día</button>' : '');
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
    const cab = '<div class="grow"><div class="name">' + esc(c.etiqueta) + '</div><div class="sub">' +
      c.desde + '–' + c.hasta + (c.profe ? ' · ' + esc(c.profe) : '') + '</div></div>';
    const cambiar = '<button type="button" class="btn ghost small" data-accion="limpiar" ' + datos + '>Cambiar</button>';
    let html;
    if (est.every((e) => e === null)) {
      html = '<div class="row">' + cab + '</div><div class="btns"><button type="button" class="btn go" data-accion="fui" ' + datos + '>Fui</button>' +
        '<button type="button" class="btn stop" data-accion="falte" ' + datos + '>Falté</button></div>';
    } else if (est.every((e) => e === 'fui')) {
      html = '<div class="row">' + cab + '<span class="estado ok">Fui</span>' + cambiar + '</div><div class="meta">' + margenClase(fecha, c) + '</div>';
    } else {
      const tarde = est[0] === 'retraso';
      const faltasClase = estado.faltas.filter((f) => f.fecha === fecha && c.horas.includes(f.hora) && !f.retraso);
      const justif = faltasClase.length > 0 && faltasClase.every((f) => f.justificada);
      const chips = c.horas.length > 1 ? '<div class="horas" role="group" aria-label="Horas">' + c.horas.map((h, i) =>
        '<button type="button" class="btn small" data-accion="hora" data-fecha="' + fecha + '" data-hora="' + h + '" aria-pressed="' + (est[i] === 'falta' || est[i] === 'retraso') + '">' +
        h + (est[i] === 'retraso' ? ' tarde' : est[i] === 'falta' ? ' falté' : est[i] === 'fui' ? ' fui' : '') + '</button>').join('') + '</div>' : '';
      html = '<div class="row">' + cab + '<span class="estado mal">' + (tarde ? 'Tarde' : 'Falté') + '</span>' + cambiar + '</div>' + chips +
        '<div class="btns"><button type="button" class="btn small" data-accion="tarde" ' + datos + ' aria-pressed="' + tarde + '">Llegué tarde</button>' +
        (faltasClase.length ? '<button type="button" class="btn small" data-accion="justif" ' + datos + ' aria-pressed="' + justif + '">Justificada</button>' : '') + '</div>';
    }
    return '<div class="card clase">' + html + '</div>';
  }

  function preguntaHtml(d) {
    const abiertoD = diaAbierto === d;
    return '<div class="card"><div class="name">' + mayus(fechaLarga(d)) + '</div><div class="sub">¿Fuiste a todo?</div>' +
      '<div class="btns"><button type="button" class="btn go" data-accion="sitodo" data-fecha="' + d + '">Sí</button>' +
      '<button type="button" class="btn stop" data-accion="abrir" data-fecha="' + d + '" aria-expanded="' + abiertoD + '">Falté a…</button>' +
      '<button type="button" class="btn ghost" data-accion="sinclase" data-fecha="' + d + '">No hubo clase</button></div>' +
      (abiertoD ? diaHtml(d) : '') + '</div>';
  }

  function simularHtml(f) {
    const dias = C.diasClase(f, 15, estado.sinClase);
    if (!dias.length) return '';
    if (simDia && !dias.includes(simDia)) simDia = null;
    return '<h2>¿Y si falto todo un día?</h2>' +
      '<div class="dias" role="group" aria-label="Días">' + dias.map((d) =>
        '<button type="button" data-accion="sim" data-fecha="' + d + '" aria-pressed="' + (simDia === d) + '"><small>' + DIAS[C.diaSemana(d) - 1] +
        '</small><b>' + +d.slice(8, 10) + '</b><small>' + MESES[+d.slice(5, 7) - 1] + '</small></button>').join('') + '</div>' +
      (simDia ? semaforoHtml(simDia, BANDERA_SIM, true) : '<p class="muted">Toca un día. No se apunta nada.</p>');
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
    let html = '<div class="top"><h1>Comprobar</h1><span class="chip">' + (dc === null ? 'nunca' : dc === 0 ? 'hoy' : 'hace ' + dc + (dc === 1 ? ' día' : ' días')) + '</span></div>';
    if (!lectura) {
      html += '<div class="card"><b>Copia tus faltas de iEduca</b><p class="muted" style="margin-top:4px">Selecciona toda la lista, cópiala y toca el botón.</p>' +
        '<div class="btns"><button type="button" class="btn primary" data-accion-c="pegar">Pegar lista</button></div>' +
        '<details' + (pegarAMano ? ' open' : '') + '><summary>Pegar a mano</summary>' +
        '<textarea id="texto" rows="6" placeholder="Pega aquí la lista"></textarea>' +
        '<div class="btns"><button type="button" class="btn" data-accion-c="leer">Leer</button></div></details></div>';
    } else {
      const r = lectura.resumen;
      if (!lectura.faltas.length) {
        html += '<div class="card warn"><b>No hay faltas en lo que has pegado.</b>' + (lectura.dudosas.length ? '<br><span class="muted">' + lectura.dudosas.length + ' líneas sin entender (abajo).</span>' : '') + '</div>';
      } else {
        const caja = (n, t) => '<div class="card"><span class="big">' + n + '</span><span class="muted">' + t + '</span></div>';
        html += '<div class="stats">' + caja(r.total, 'en iEduca') + caja(r.nuevas, 'nuevas') + caja(r.justificar, 'pasan a justificadas') + caja(r.soloMias, 'solo tuyas, se quitan') + '</div>' +
          '<p class="muted" style="margin:10px 2px">Lo apuntado después del ' + fechaLarga(r.ultima) + ' se queda.</p>' +
          '<button type="button" class="btn primary wide" data-accion-c="usar">Usar la lista de iEduca</button>';
      }
      if (lectura.dudosas.length) {
        html += '<h2>No se cuentan (' + lectura.dudosas.length + ')</h2><div class="card"><ul class="list" style="border:0;margin:0">' + lectura.dudosas.map((d) =>
          '<li><span class="grow"><b>' + esc(d.motivo) + '</b><small>' + esc(d.linea) + '</small></span></li>').join('') + '</ul></div>';
      }
      html += '<div class="btns"><button type="button" class="btn ghost" data-accion-c="cancelar">Cancelar</button></div>';
    }
    html += '<details class="card"><summary>Atajo de iPhone (3 toques)</summary><ol>' +
      '<li>En <b>Atajos</b>, crea «Pasar a NoVoy».</li>' +
      '<li>Activa <b>Mostrar en hoja para compartir</b> con <b>páginas web de Safari</b>.</li>' +
      '<li>Acción <b>Ejecutar JavaScript en página web</b>: <code>completion(document.body.innerText)</code></li>' +
      '<li>Acción <b>Copiar al portapapeles</b>.</li>' +
      '<li>Acción <b>Abrir URL</b>: <code>' + esc(location.origin + location.pathname) + '#comprobar</code></li>' +
      '</ol><p class="muted">En iEduca: Compartir → «Pasar a NoVoy» → «Pegar lista». Si no sale nada, copia y pega a mano.</p></details>';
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
    let html = '<div class="top"><h1>Módulos</h1><span class="chip">límite 25 %</span></div>';
    html += '<div class="seg" role="group" aria-label="Trimestre">' + [1, 2, 3].map((n) =>
      '<button type="button" data-trimestre="' + n + '" aria-pressed="' + (n === t) + '"' + (n === actual ? ' class="now" title="ahora"' : '') + '>' + ['1r', '2n', '3r'][n - 1] + ' trim.</button>').join('') + '</div>';
    if (estado.ejemplo) html += ejemploHtml();
    html += res.modulos.map((m) => filaModulo(m, t)).join('');
    const notas = [];
    if (res.sinModulo > 0) notas.push('<b>' + horas(arriba(res.sinModulo)) + ' sin módulo</b> (horas que la hoja no asigna esa semana).');
    if (res.dudosas.length) notas.push('<b>' + res.dudosas.length + (res.dudosas.length === 1 ? ' falta no cuenta' : ' faltas no cuentan') + ':</b> ' + esc(res.dudosas[0].motivo) + '.');
    if (notas.length) html += '<div class="card warn">' + notas.join('<br>') + '</div>';
    vista.innerHTML = html;
  }

  function filaModulo(m, t) {
    const color = tono(C.color(m.margen, m.limite));
    const pasa = m.margen < 0;
    // la barra llega al 100 % con 1,25 veces el límite; la raya marca el límite
    const ancho = m.limite > 0 ? Math.min(100, (m.faltas / (m.limite * 1.25)) * 100) : 0;
    const tags = [];
    if (m.aproximado) tags.push('<span class="tag">aprox.</span>');
    if (m.puedeSerMenos && color !== 'verde') tags.push('<span class="tag amarillo">puede ser menos</span>');
    const abiertoAqui = abierto === m.modulo;
    return '<div class="card">' +
      '<button type="button" class="mod" data-modulo="' + esc(m.modulo) + '" aria-expanded="' + abiertoAqui + '" style="background:none;border:0;padding:0">' +
      '<span class="row"><span class="dot ' + color + '"></span><span class="grow"><span class="name">' + esc(NOMBRES[m.modulo] || m.modulo) + '</span>' +
      '<span class="sub" style="display:block">llevas ' + coma(arriba(m.faltas)) + ' de ' + horas(abajo(m.limite)) + '</span></span>' +
      '<span class="num ' + color + '">' + (pasa ? '−' + horas(arriba(-m.margen)) : horas(abajo(m.margen))) + '<small>' + (pasa ? 'te pasas' : 'te quedan') + '</small></span></span>' +
      '<span class="bar" aria-hidden="true" style="display:block"><i class="' + color + '" style="width:' + ancho.toFixed(1) + '%"></i><s style="left:80%"></s></span>' +
      (tags.length ? '<span class="meta">' + tags.join('') + '</span>' : '') +
      '</button>' + (abiertoAqui ? listaFaltas(m.modulo, t) : '') + '</div>';
  }

  function listaFaltas(modulo, t) {
    const filas = estado.faltas.map((f) => ({ f, r: C.resolver(f) }))
      .filter(({ r }) => r.trimestre === t && ((r.A[modulo] || 0) > 1e-9 || (r.B[modulo] || 0) > 1e-9))
      .sort((a, b) => (b.f.fecha + (b.f.hora || '')).localeCompare(a.f.fecha + (a.f.hora || '')));
    if (!filas.length) return '<p class="muted" style="margin-top:12px">Sin faltas este trimestre.</p>';
    return '<ul class="list">' + filas.map(({ f, r }) => {
      const bloque = f.hora ? D.horario.find((b) => b.dia === C.diaSemana(f.fecha) && b.hora === f.hora) : null;
      const etiqueta = f.etiqueta || (bloque && bloque.etiqueta) || ETIQUETA[modulo] || '';
      const cuenta = Math.max(r.A[modulo] || 0, r.B[modulo] || 0);
      const detalle = [f.hora || 'sin hora', etiqueta, f.retraso ? 'retraso' : f.vaga ? 'vaga' : '', f.justificada ? 'justificada' : '']
        .filter(Boolean).join(' · ');
      return '<li><span class="grow">' + fechaCorta(f.fecha) + ' · ' + horas(arriba(cuenta)) + '<small>' + esc(detalle) + '</small></span>' +
        '<button type="button" class="btn small" data-justificar="' + esc(f.id) + '" aria-pressed="' + !!f.justificada + '">Justif.</button>' +
        '<button type="button" class="btn small stop" data-borrar="' + esc(f.id) + '" aria-label="Borrar">✕</button></li>';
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
    el.classList.add('on');
    clearTimeout(temporizador);
    temporizador = setTimeout(() => { el.classList.remove('on'); deshacer = null; }, 6000);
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
      document.getElementById('aviso').classList.remove('on');
      fn();
    }
  });
  window.addEventListener('hashchange', pintar);
  pintar();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
