(function () {
  'use strict';
  var datosEl = document.getElementById('datos');
  var D = datosEl ? JSON.parse(datosEl.textContent) : { productos: {}, base: location.origin };
  var P = D.productos || {};
  var OF = D.ofertas || [], HG = D.horarioOfertas || null, U = window.UNIofertas || null;
  // Video de la portada: con "ahorro de datos" o conexión muy lenta se deja solo la imagen.
  try {
    var cx = navigator.connection;
    if (cx && (cx.saveData || /(^|-)2g$/.test(cx.effectiveType || ''))) {
      var vd = document.querySelector('.hero-vid');
      if (vd) vd.parentNode.removeChild(vd);
    }
  } catch (e) { /* sin API de conexión */ }
  // Con "reducir movimiento" (o animaciones apagadas en Windows) el video de la portada no se oculta: queda quieto, mostrando su primer cuadro.
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Array.prototype.forEach.call(document.querySelectorAll('.hero-vid video'), function (v) { v.removeAttribute('autoplay'); v.pause(); });
    }
  } catch (e) { /* sin matchMedia */ }
  // Portada «Banner a todo el ancho» con video: con ahorro de datos o conexión muy lenta se deja solo la imagen (si no hay imagen, no se muestra); con «reducir movimiento» queda quieto.
  try {
    Array.prototype.forEach.call(document.querySelectorAll('.portada-banner video'), function (v) {
      var cx2 = navigator.connection;
      var lento = cx2 && (cx2.saveData || /(^|-)2g$/.test(cx2.effectiveType || ''));
      var quieto2 = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lento) {
        var sec = v.closest('.portada-banner'), pst = v.getAttribute('poster');
        if (pst) { var im = document.createElement('img'); im.src = pst; im.alt = ''; v.parentNode.replaceChild(im, v); }
        else if (sec) sec.parentNode.removeChild(sec);
      } else if (quieto2) { v.removeAttribute('autoplay'); v.pause(); }
    });
  } catch (e) { /* sin API de conexión */ }
  // Videos de las tarjetas de catálogos: con ahorro de datos o conexión muy lenta se saca el video (queda la foto); con «reducir movimiento» queda quieto.
  try {
    var cx3 = navigator.connection;
    var lento3 = cx3 && (cx3.saveData || /(^|-)2g$/.test(cx3.effectiveType || ''));
    var quieto3 = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.prototype.forEach.call(document.querySelectorAll('video.catlg-video'), function (v) {
      if (lento3) v.parentNode.removeChild(v);
      else if (quieto3) { v.removeAttribute('autoplay'); v.pause(); }
      else v.addEventListener('loadeddata', function () { v.classList.add('listo'); });
    });
  } catch (e) { /* sin API de conexión */ }
  // Video de la portada: aparece con un fundido cuando ya puede reproducirse (la imagen de portada queda de fondo mientras carga).
  try {
    document.documentElement.classList.add('js');
    var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.prototype.forEach.call(document.querySelectorAll('.hero-vid video'), function (vh) {
      var listo = function () { vh.classList.add('listo'); };
      vh.addEventListener('loadeddata', listo);
      vh.addEventListener('playing', listo);
      if (vh.readyState >= 2) listo();
      var pl = !quieto && vh.play ? vh.play() : null;
      if (pl && pl.catch) pl.catch(function () { /* el navegador pide un toque: queda la imagen de portada */ });
    });
  } catch (e) { /* sin video */ }
  var CLAVE = 'unicom_tienda_carrito';
  var ESTATICO = D.modo === 'estatico';
  var carrito = leer();

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }

  function leer() {
    try { var v = JSON.parse(localStorage.getItem(CLAVE) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; }
  }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(carrito)); } catch (e) { /* sin almacenamiento: el carrito vive solo en esta visita */ } }

  function plata(n) {
    var neg = n < 0; n = Math.abs(Math.round(n * 100) / 100);
    var partes = n.toFixed(2).split('.');
    var ent = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (neg ? '-' : '') + '$ ' + ent + (partes[1] === '00' ? '' : ',' + partes[1]);
  }

  var toastEl;
  function aviso(txt) {
    if (!toastEl) { toastEl = el('div', 'toast'); toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.textContent = txt; toastEl.classList.add('v');
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { toastEl.classList.remove('v'); }, 2400);
  }

  // Producto que ya no existe (se borró o se despublicó) se saca solo del carrito.
  function limpiar() {
    Object.keys(carrito).forEach(function (id) { if (!P[id] || !(carrito[id] > 0)) delete carrito[id]; });
  }

  function cantidadTotal() { return Object.keys(carrito).reduce(function (a, id) { return a + carrito[id]; }, 0); }

  /* ---------- Ofertas (se evalúan acá, con la hora de Argentina: la copia en la nube es estática) ---------- */
  function prodOferta(id) { var p = P[id]; return p ? { id: p.pid || Number(id), categoria: p.c || '', subrubro: p.sr || '', precio_final: p.p } : null; }
  function hayOfertas() { return !!(U && OF.length); }
  // Ofertas del carrito: por producto { pct, texto, lineaOriginal, linea, ahorro }
  function ofertasCarrito() {
    var r = {};
    if (!hayOfertas()) return r;
    var ids = Object.keys(carrito), por = {};
    ids.forEach(function (id) { por[P[id].pid || id] = prodOferta(id); });
    var res = U.calcularOfertas(ids.map(function (id) { return { producto_id: P[id].pid || Number(id), cantidad: carrito[id], precio: P[id].p }; }), OF, por, U.ahoraEnArgentina(), HG, 'tienda');
    ids.forEach(function (id, i) {
      var o = res[i], orig = Math.round(carrito[id] * P[id].p * 100) / 100;
      if (o && o.pct > 0) { var lin = Math.round(orig * (1 - o.pct / 100) * 100) / 100; r[id] = { pct: o.pct, texto: o.texto, orig: orig, linea: lin, ahorro: orig - lin }; }
    });
    return r;
  }
  function lineaPlata(id, of) { return of && of[id] ? of[id].linea : carrito[id] * P[id].p; }
  function totalPlata() { var of = ofertasCarrito(); return Object.keys(carrito).reduce(function (a, id) { return a + lineaPlata(id, of); }, 0); }
  function ahorroTotal() { var of = ofertasCarrito(); return Object.keys(of).reduce(function (a, id) { return a + of[id].ahorro; }, 0); }

  function pintarContador() {
    limpiar();
    var b = $('#carrito-n'); if (!b) return;
    var n = cantidadTotal(); b.textContent = n; b.hidden = n === 0;
  }

  function agregar(id, delta) {
    var p = P[id]; if (!p) return;
    var actual = carrito[id] || 0, nuevo = actual + delta;
    if (p.sin) { aviso('Este producto no tiene stock'); return; }
    if (p.s != null && nuevo > p.s) { aviso('Solo hay ' + p.s + ' disponible' + (p.s === 1 ? '' : 's')); nuevo = p.s; }
    if (nuevo <= 0) delete carrito[id]; else carrito[id] = nuevo;
    guardar(); pintarContador();
    if (delta > 0 && nuevo > actual) aviso('Agregado: ' + p.n);
    if ($('#panel').classList.contains('abierto')) pintarPanel();
  }

  function compartir(id) {
    var p = P[id]; if (!p) return;
    var url = D.urlProducto ? D.urlProducto.replace('{id}', id) : (D.base || location.origin) + '/tienda/p/' + id;
    var oe = hayOfertas() ? U.ofertaParaProducto(prodOferta(id), OF, U.ahoraEnArgentina(), HG, 'tienda') : null;
    var texto = p.n + ' — ' + plata(oe && oe.precioNuevo ? oe.precioNuevo : p.p) + (oe ? ' (' + oe.texto + ')' : '') + (p.st ? ' · ' + p.st : '');
    if (navigator.share) {
      navigator.share({ title: p.n, text: texto, url: url }).catch(function () { /* canceló */ });
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto + '\n' + url).then(function () { aviso('Enlace copiado'); }, function () { window.prompt('Copiá el enlace', url); });
    } else { window.prompt('Copiá el enlace', url); }
  }

  /* ---------- Panel del pedido ---------- */
  var vista = 'carrito';
  var panel = $('#panel'), velo = $('#velo'), cuerpo = $('#panel-cuerpo'), pie = $('#panel-pie'), titulo = $('#panel-titulo');

  function abrir() { vista = 'carrito'; panel.classList.add('abierto'); velo.classList.add('abierto'); pintarPanel(); }
  function cerrar() { panel.classList.remove('abierto'); velo.classList.remove('abierto'); }

  function pintarPanel() {
    limpiar(); cuerpo.textContent = ''; pie.textContent = '';
    if (vista === 'carrito') pintarCarrito(); else if (vista === 'datos') pintarDatos();
  }

  function pintarCarrito() {
    titulo.textContent = 'Tu pedido';
    var ids = Object.keys(carrito);
    if (!ids.length) {
      cuerpo.appendChild(el('p', 'vacio', 'Todavía no agregaste productos.'));
      var seguir = el('button', 'btn', 'Seguir viendo'); seguir.onclick = cerrar; pie.appendChild(seguir);
      return;
    }
    var ofC = ofertasCarrito();
    ids.forEach(function (id) {
      var p = P[id], l = el('div', 'linea');
      if (p.f) { var im = el('img'); im.src = p.f; im.alt = ''; l.appendChild(im); } else l.appendChild(el('div', 'mini'));
      var d = el('div', 'd'); d.appendChild(el('b', null, p.n));
      if (ofC[id]) {
        var sp = el('span', null, plata(p.p) + ' c/u · '); var tc = el('s', null, plata(ofC[id].orig)); sp.appendChild(tc); sp.appendChild(document.createTextNode(' ' + plata(ofC[id].linea))); d.appendChild(sp);
        d.appendChild(el('span', 'of-linea', '🏷 ' + ofC[id].texto + ' — ahorrás ' + plata(ofC[id].ahorro)));
      } else d.appendChild(el('span', null, plata(p.p) + ' c/u'));
      l.appendChild(d);
      var c = el('div', 'cant');
      var menos = el('button', null, '−'); menos.setAttribute('aria-label', 'Quitar uno'); menos.onclick = function () { agregar(id, -1); };
      var mas = el('button', null, '+'); mas.setAttribute('aria-label', 'Agregar uno'); mas.onclick = function () { agregar(id, 1); };
      c.appendChild(menos); c.appendChild(el('span', null, String(carrito[id]))); c.appendChild(mas); l.appendChild(c);
      cuerpo.appendChild(l);
    });
    var ah = ahorroTotal(); if (ah > 0) { var ra = el('div', 'ahorro-of'); ra.appendChild(el('span', null, '🏷 Ahorrás con ofertas')); ra.appendChild(el('span', null, plata(ah))); pie.appendChild(ra); }
    var t = el('div', 'total'); t.appendChild(el('span', null, 'Total')); t.appendChild(el('span', null, plata(totalPlata()))); pie.appendChild(t);
    pie.appendChild(el('p', 'nota', ESTATICO ? 'Tu pedido se envía por WhatsApp al local, que te confirma disponibilidad y retiro. Los precios incluyen IVA.' : 'Reservás ahora y pagás al retirar en el local. Los precios incluyen IVA.'));
    var sig = el('button', 'btn btn-ac', 'Continuar'); sig.onclick = function () { vista = 'datos'; pintarPanel(); }; pie.appendChild(sig);
  }

  function campo(id, etiqueta, tipo, requerido, extra) {
    var w = el('div', 'campo'), l = el('label', null, etiqueta + (requerido ? ' *' : '')); l.htmlFor = id;
    var i = tipo === 'textarea' ? el('textarea') : el('input'); i.id = id;
    if (tipo !== 'textarea') i.type = tipo; else i.rows = 2;
    if (extra) Object.keys(extra).forEach(function (k) { i.setAttribute(k, extra[k]); });
    w.appendChild(l); w.appendChild(i); return w;
  }

  function pintarDatos() {
    titulo.textContent = 'Tus datos';
    var f = el('form'); f.id = 'form-pedido'; f.noValidate = true;
    var err = el('div', 'error'); err.hidden = true; f.appendChild(err);
    f.appendChild(campo('f-nombre', 'Nombre y apellido', 'text', true, { autocomplete: 'name', maxlength: '120' }));
    f.appendChild(campo('f-tel', 'Teléfono / WhatsApp', 'tel', true, { autocomplete: 'tel', maxlength: '40', inputmode: 'tel' }));
    f.appendChild(campo('f-mail', 'Email (opcional)', 'email', false, { autocomplete: 'email', maxlength: '120' }));
    f.appendChild(campo('f-dir', 'Dirección de envío (opcional)', 'text', false, { autocomplete: 'street-address', maxlength: '200' }));
    f.appendChild(campo('f-notas', 'Aclaraciones (opcional)', 'textarea', false, { maxlength: '400' }));
    f.appendChild(el('p', 'nota', 'Si dejás dirección coordinamos el envío; si no, lo retirás en el local.'));
    cuerpo.appendChild(f);
    try { var g = JSON.parse(localStorage.getItem('unicom_tienda_datos') || '{}'); if (g.n) $('#f-nombre').value = g.n; if (g.t) $('#f-tel').value = g.t; if (g.e) $('#f-mail').value = g.e; } catch (e) { /* sin datos guardados */ }

    var t = el('div', 'total'); t.appendChild(el('span', null, 'Total')); t.appendChild(el('span', null, plata(totalPlata()))); pie.appendChild(t);
    var enviar = el('button', 'btn btn-ac', ESTATICO ? 'Enviar pedido por WhatsApp' : 'Confirmar reserva'); enviar.type = 'submit'; enviar.setAttribute('form', 'form-pedido');
    var volver = el('button', 'btn', 'Volver'); volver.onclick = function () { vista = 'carrito'; pintarPanel(); };
    pie.appendChild(enviar); pie.appendChild(volver);

    f.onsubmit = function (ev) {
      ev.preventDefault();
      var nombre = $('#f-nombre').value.trim(), tel = $('#f-tel').value.trim();
      function fallo(m) { err.textContent = m; err.hidden = false; }
      if (!nombre) return fallo('Ingresá tu nombre.');
      if (tel.replace(/\D/g, '').length < 6) return fallo('Ingresá un teléfono para poder avisarte.');
      var mail = $('#f-mail').value.trim();
      if (mail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return fallo('El email no parece válido.');
      if (ESTATICO) return enviarPorWhatsapp(nombre, tel, mail);
      enviar.disabled = true; enviar.textContent = 'Enviando…'; err.hidden = true;
      var items = Object.keys(carrito).map(function (id) { var pp = P[id], it = { producto_id: pp.pid || Number(id), cantidad: carrito[id] }; if (pp.vid) it.variante_id = pp.vid; return it; });
      fetch('/api/tienda/pedidos', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cliente_nombre: nombre, cliente_telefono: tel, cliente_email: mail || null, direccion_envio: $('#f-dir').value.trim() || null, notas: $('#f-notas').value.trim() || null, items: items })
      }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (r) {
          if (!r.ok) throw new Error(r.j.error || 'No pudimos registrar el pedido. Probá de nuevo.');
          try { localStorage.setItem('unicom_tienda_datos', JSON.stringify({ n: nombre, t: tel, e: mail })); } catch (e) { /* ok */ }
          var resumen = Object.keys(carrito).map(function (id) { return carrito[id] + ' x ' + P[id].n; }).join(', ');
          var total = totalPlata();
          carrito = {}; guardar(); pintarContador();
          pintarListo(r.j.id, total, resumen);
        })
        .catch(function (e) { fallo(e.message); enviar.disabled = false; enviar.textContent = 'Confirmar reserva'; });
    };
  }

  // Versión publicada en la nube: no hay servidor para guardar la reserva, así que el pedido sale como mensaje de WhatsApp al local.
  function enviarPorWhatsapp(nombre, tel, mail) {
    if (!D.whatsapp) { aviso('Esta tienda todavía no tiene un WhatsApp para recibir pedidos'); return; }
    var ofW = ofertasCarrito();
    var lineas = Object.keys(carrito).map(function (id) { return '• ' + carrito[id] + ' x ' + P[id].n + ' — ' + plata(lineaPlata(id, ofW)) + (ofW[id] ? ' (' + ofW[id].texto + ')' : ''); });
    var total = totalPlata();
    var texto = 'Hola! Quiero reservar este pedido:\n' + lineas.join('\n') + '\nTotal: ' + plata(total) +
      '\n\nNombre: ' + nombre + '\nTeléfono: ' + tel + (mail ? '\nEmail: ' + mail : '') +
      ($('#f-dir').value.trim() ? '\nEnvío a: ' + $('#f-dir').value.trim() : '\nRetiro en el local') +
      ($('#f-notas').value.trim() ? '\nAclaraciones: ' + $('#f-notas').value.trim() : '');
    var url = 'https://wa.me/' + D.whatsapp + '?text=' + encodeURIComponent(texto);
    try { localStorage.setItem('unicom_tienda_datos', JSON.stringify({ n: nombre, t: tel, e: mail })); } catch (e) { /* ok */ }
    carrito = {}; guardar(); pintarContador();
    vista = 'listo'; cuerpo.textContent = ''; pie.textContent = ''; titulo.textContent = 'Casi listo';
    var w = el('div', 'listo');
    w.appendChild(el('h3', null, 'Enviá el mensaje por WhatsApp'));
    w.appendChild(el('p', 'nota', 'Te abrimos WhatsApp con tu pedido armado (' + plata(total) + '). Tocá enviar para que el local lo reciba y te confirme.'));
    cuerpo.appendChild(w);
    var a = el('a', 'btn btn-ac', 'Abrir WhatsApp'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; pie.appendChild(a);
    var ok = el('button', 'btn', 'Cerrar'); ok.onclick = cerrar; pie.appendChild(ok);
    window.open(url, '_blank', 'noopener');
  }

  function pintarListo(nro, total, resumen) {
    vista = 'listo'; cuerpo.textContent = ''; pie.textContent = ''; titulo.textContent = 'Reserva enviada';
    var w = el('div', 'listo');
    w.appendChild(el('div', null, '¡Gracias!'));
    w.appendChild(el('h3', null, 'Tu pedido quedó reservado'));
    w.appendChild(el('div', 'nro', '#' + nro));
    w.appendChild(el('p', 'nota', 'Total estimado ' + plata(total) + '. Te vamos a avisar cuando esté listo para retirar y pagás en el local.'));
    cuerpo.appendChild(w);
    if (D.whatsapp) {
      var a = el('a', 'btn', 'Avisar por WhatsApp'); a.target = '_blank'; a.rel = 'noopener';
      a.href = 'https://wa.me/' + D.whatsapp + '?text=' + encodeURIComponent('Hola! Reservé el pedido #' + nro + ' en la tienda: ' + resumen + ' (' + plata(total) + ').');
      pie.appendChild(a);
    }
    var ok = el('button', 'btn btn-ac', 'Cerrar'); ok.onclick = cerrar; pie.appendChild(ok);
  }

  /* ---------- Catálogo: buscar y filtrar ---------- */
  var q = $('#q'), cats = $$('.cat'), tarjetas = $$('.grid .card[data-n]'), catActual = '', soloOfertas = false;
  // Catálogo elegido con ?c=<enlace>: solo se muestran sus productos. Sin ?c= se ve la tienda general (los que no son solo de un catálogo).
  var catPedido = (new URLSearchParams(location.search).get('c') || '').toLowerCase();
  var catInfo = null; (D.catalogos || []).forEach(function (x) { if (x.slug === catPedido) catInfo = x; });
  var enModoCat = !!catPedido;
  function dentro(c) {
    if (enModoCat) return !!catInfo && (' ' + (c.getAttribute('data-cats') || '') + ' ').indexOf(' ' + catPedido + ' ') !== -1;
    return !c.hasAttribute('data-solo');
  }
  function sinTildes(s) { return s.normalize ? s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : s.toLowerCase(); }
  function filtrar() {
    var t = q ? sinTildes(q.value.trim()) : '', visibles = 0;
    tarjetas.forEach(function (c) {
      var ok = dentro(c) && (!catActual || c.getAttribute('data-c') === catActual) && (!t || c.getAttribute('data-n').indexOf(t) !== -1) && (!soloOfertas || c.hasAttribute('data-of'));
      c.hidden = !ok; if (ok) visibles++;
    });
    var v = $('#sin-resultados'); if (v) v.hidden = visibles !== 0;
  }
  // Las categorías que no tienen ningún producto en esta vista no se ofrecen.
  function ajustarCategorias() {
    var hay = {}; tarjetas.forEach(function (c) { if (dentro(c)) hay[c.getAttribute('data-c') || ''] = true; });
    cats.forEach(function (b) { var k = b.getAttribute('data-c') || ''; if (k && !hay[k]) b.hidden = true; });
    $$('#cat-sel option').forEach(function (o) { if (o.value && o.value.charAt(0) !== '_' && !hay[o.value]) o.hidden = true; });
    $$('.cat-card').forEach(function (t) { var k = t.getAttribute('data-cat') || ''; if (k && !hay[k]) t.hidden = true; });
    var sec = $('#categorias'); if (sec && !$$('.cat-card:not([hidden])').length) sec.hidden = true; // solo la sección de categorías (no la de catálogos, que comparte la clase)
  }
  if (enModoCat || tarjetas.some(function (c) { return c.hasAttribute('data-solo'); })) { ajustarCategorias(); filtrar(); }
  if (enModoCat) { var secCats = $('#catalogos'); if (secCats) secCats.hidden = true; }
  if (enModoCat) {
    var cuerpoCat = $('#catalogo');
    if (cuerpoCat) {
      var banda = el('div', 'cat-banda');
      var nTarj = tarjetas.filter(dentro).length;
      if (catInfo) {
        banda.appendChild(el('span', 'cat-tit', catInfo.nombre));
        banda.appendChild(el('span', 'cat-pill', 'Catálogo'));
        banda.appendChild(el('span', 'cat-n', nTarj + (nTarj === 1 ? ' producto' : ' productos')));
        document.title = catInfo.nombre + ' — ' + (D.nombre || 'Tienda');
      } else {
        banda.appendChild(el('span', 'cat-tit', 'Este catálogo no está disponible'));
        var vacio = $('#sin-resultados'); if (vacio) { vacio.textContent = 'El catálogo que buscás no existe o ya no está disponible.'; vacio.hidden = false; }
      }
      cuerpoCat.insertBefore(banda, cuerpoCat.firstChild);
      var tit = $('.mod-titulo'); if (tit) tit.hidden = true;
    }
  }
  if (q) q.addEventListener('input', filtrar);
  var sel = $('#cat-sel'), tiles = $$('.cat-card');
  // Un solo lugar para elegir categoría / ofertas: lo usan los botones, el desplegable y las tarjetas de categoría.
  function setFiltro(cat, ofertas) {
    catActual = cat || ''; soloOfertas = !!ofertas;
    cats.forEach(function (b) {
      var on = b.hasAttribute('data-ofertas') ? soloOfertas : (!soloOfertas && (b.getAttribute('data-c') || '') === catActual);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (sel) sel.value = soloOfertas ? '__ofertas' : catActual;
    filtrar();
  }
  cats.forEach(function (b) { b.addEventListener('click', function () { setFiltro(b.getAttribute('data-c') || '', b.hasAttribute('data-ofertas')); }); });
  if (sel) sel.addEventListener('change', function () { if (sel.value.indexOf('__c:') === 0 || sel.value === '__todo') return; setFiltro(sel.value === '__ofertas' ? '' : sel.value, sel.value === '__ofertas'); });
  tiles.forEach(function (t) {
    t.addEventListener('click', function () {
      setFiltro(t.getAttribute('data-cat') || '', false);
      var c = $('#catalogo'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
  // Los catálogos aparecen junto a las categorías (desplegable o botones): elegir uno abre su vista (?c=...), y desde ahí se vuelve a la tienda completa.
  (function () {
    var lista = (D.catalogos || []).filter(function (x) {
      return tarjetas.some(function (c) { return (' ' + (c.getAttribute('data-cats') || '') + ' ').indexOf(' ' + x.slug + ' ') !== -1; });
    });
    if (!lista.length) return;
    var base = location.pathname;
    function ir(slug) { location.href = base + (slug ? '?c=' + encodeURIComponent(slug) : '') + '#catalogo'; }
    if (sel) {
      if (enModoCat) { var o0 = document.createElement('option'); o0.value = '__todo'; o0.textContent = '← Volver a toda la tienda'; sel.appendChild(o0); }
      var g = document.createElement('optgroup'); g.label = 'Catálogos';
      lista.forEach(function (x) { var o = document.createElement('option'); o.value = '__c:' + x.slug; o.textContent = '📚 ' + x.nombre; g.appendChild(o); });
      sel.appendChild(g);
      sel.addEventListener('change', function () {
        if (sel.value === '__todo') ir('');
        else if (sel.value.indexOf('__c:') === 0) ir(sel.value.slice(4));
      });
    }
    var barra = (!sel && cats.length) ? cats[0].parentNode : null; // con desplegable, los catálogos van ahí y no se repiten como botones
    if (barra) {
      if (enModoCat) { var a0 = el('a', 'cat cat-catalogo', '← Toda la tienda'); a0.href = base + '#catalogo'; barra.insertBefore(a0, barra.firstChild); }
      lista.forEach(function (x) {
        var a = el('a', 'cat cat-catalogo', '📚 ' + x.nombre); a.href = base + '?c=' + encodeURIComponent(x.slug) + '#catalogo';
        if (enModoCat && x.slug === catPedido) a.setAttribute('aria-pressed', 'true');
        barra.appendChild(a);
      });
    }
  })();
  var inicial = new URLSearchParams(location.search).get('cat');
  if (inicial) setFiltro(inicial, false);

  document.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-accion]'); if (!b) return;
    var a = b.getAttribute('data-accion'), id = b.getAttribute('data-id');
    if (a === 'agregar') agregar(id, 1);
    else if (a === 'compartir') compartir(id);
    else if (a === 'carrito') abrir();
    else if (a === 'ver-ofertas') { setFiltro('', true); var gr = $('.grid'); if (gr && gr.scrollIntoView) gr.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (a === 'buscar') { if (q) { var cc = $('#catalogo'); if (cc && cc.scrollIntoView) cc.scrollIntoView({ behavior: 'smooth', block: 'start' }); q.focus(); } else location.href = D.urlTienda || '/tienda'; }
    else if (a === 'cerrar') cerrar();
    else if (a === 'compartir-tienda') {
      var u = D.urlTienda || ((D.base || location.origin) + '/tienda'); if (catInfo) u += (u.indexOf('?') === -1 ? '?' : '&') + 'c=' + encodeURIComponent(catInfo.slug); var tx = (D.nombre || 'Nuestra tienda') + ' — mirá los productos, precios y stock:';
      if (navigator.share) navigator.share({ title: D.nombre || 'Tienda', text: tx, url: u }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(tx + '\n' + u).then(function () { aviso('Enlace copiado'); });
    }
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') cerrar(); });

  var act = $('#actualizado');
  if (act && D.estado && window.fetch) {
    fetch(D.estado, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.publicado_en) act.textContent = 'Precios y stock actualizados el ' + new Date(j.publicado_en).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
    }).catch(function () {});
  }

  // Galería de la ficha: fotos, video y modelo 3D (el visor 3D se baja recién cuando alguien toca "3D").
  $$('[data-galeria]').forEach(function (g) {
    var escena = $('[data-escenario]', g), nombre = g.getAttribute('data-nombre') || '', visorUrl = g.getAttribute('data-visor'), cargandoVisor = null;
    function cargarVisor() {
      if (window.customElements && customElements.get('model-viewer')) return Promise.resolve();
      if (!cargandoVisor) {
        cargandoVisor = new Promise(function (ok, mal) {
          var s = document.createElement('script'); s.type = 'module'; s.src = visorUrl;
          s.onload = function () { customElements.whenDefined('model-viewer').then(ok); };
          s.onerror = function () { cargandoVisor = null; mal(new Error('visor')); };
          document.head.appendChild(s);
        });
      }
      return cargandoVisor;
    }
    function mostrar(b) {
      var t = b.getAttribute('data-g'), src = b.getAttribute('data-src'), poster = b.getAttribute('data-poster');
      $$('.mini', g).forEach(function (m) { m.classList.toggle('on', m === b); });
      escena.textContent = '';
      if (t === 'foto') {
        var im = el('img'); im.src = src; im.alt = nombre; im.setAttribute('data-zoom', ''); escena.appendChild(im);
      } else if (t === 'video') {
        var v = document.createElement('video'); v.controls = true; v.playsInline = true; v.preload = 'metadata'; if (poster) v.poster = poster; v.src = src; escena.appendChild(v);
      } else {
        var msg = el('span', 'sinfoto', 'Cargando el modelo 3D…'); escena.appendChild(msg);
        cargarVisor().then(function () {
          if (!b.classList.contains('on')) return;
          escena.textContent = '';
          var m = document.createElement('model-viewer');
          m.setAttribute('src', src); m.setAttribute('camera-controls', ''); m.setAttribute('auto-rotate', ''); m.setAttribute('shadow-intensity', '1');
          m.setAttribute('ar', ''); m.setAttribute('touch-action', 'pan-y'); m.setAttribute('alt', 'Modelo 3D de ' + nombre);
          if (poster) m.setAttribute('poster', poster);
          escena.appendChild(m);
          var pista = el('span', 'pista3d', 'Arrastrá para girarlo'); escena.appendChild(pista);
          setTimeout(function () { if (pista.parentNode) pista.parentNode.removeChild(pista); }, 4000);
        }).catch(function () { msg.textContent = 'No se pudo cargar el modelo 3D.'; });
      }
    }
    g.addEventListener('click', function (ev) { var b = ev.target.closest('.mini'); if (b && g.contains(b)) mostrar(b); });
    var activo = $('.mini.on', g);
    if (activo && activo.getAttribute('data-g') === '3d') mostrar(activo);
  });

  // Tocar una foto de la ficha (o la lupa de una tarjeta) la agranda a pantalla completa.
  function abrirZoom(src, alt) {
    var cap = el('div', 'zoom'); cap.setAttribute('role', 'dialog'); cap.setAttribute('aria-label', 'Foto ampliada');
    var g = el('img'); g.src = src; g.alt = alt || ''; cap.appendChild(g);
    cap.addEventListener('click', function () { if (cap.parentNode) cap.parentNode.removeChild(cap); });
    document.body.appendChild(cap);
  }
  document.addEventListener('click', function (ev) {
    var lp = ev.target.closest && ev.target.closest('.lupa');
    if (lp) { ev.preventDefault(); ev.stopPropagation(); var ci = lp.parentNode.querySelector('img'); if (ci) abrirZoom(ci.currentSrc || ci.src, ci.alt); return; }
    var im = ev.target.closest && ev.target.closest('img[data-zoom]'); if (!im) return;
    abrirZoom(im.src, im.alt);
  });
  // Lupa sobre la foto de cada tarjeta (aparece al pasar el mouse) y zoom que sigue al mouse en la ficha.
  $$('.card .foto').forEach(function (f) {
    if (!f.querySelector('img')) return;
    var l = el('span', 'lupa'); l.setAttribute('role', 'button'); l.setAttribute('aria-label', 'Ampliar la foto'); l.title = 'Ampliar la foto';
    l.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>';
    f.appendChild(l);
  });
  $$('[data-escenario]').forEach(function (esc) {
    esc.addEventListener('mousemove', function (ev) {
      var im = esc.querySelector('img'); if (!im || !window.matchMedia || !matchMedia('(hover:hover)').matches) return;
      var r = esc.getBoundingClientRect();
      im.style.transformOrigin = ((ev.clientX - r.left) / r.width * 100) + '% ' + ((ev.clientY - r.top) / r.height * 100) + '%';
      im.classList.add('zoomando');
    });
    esc.addEventListener('mouseleave', function () { var im = esc.querySelector('img'); if (im) im.classList.remove('zoomando'); });
  });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') { var z = $('.zoom'); if (z && z.parentNode) z.parentNode.removeChild(z); } });

  /* ---------- Ficha: elegir color / talle ---------- */
  // Cada variante es una línea del carrito (clave "idProducto:idVariante", ya armada en P). Al elegir una cambia el precio, el stock, el
  // botón, la cinta SIN STOCK y (si hay color con foto propia) la foto grande. Con dos atributos (ej. talle y color) hay dos filas de opciones:
  // la primera es el color; al cambiarla se mantiene el talle si ese color lo tiene con stock.
  $$('[data-vars]').forEach(function (box) {
    var pid = box.getAttribute('data-vars'), base = P[pid], det = box.closest('.detalle') || document;
    if (!base) return;
    var doble = box.hasAttribute('data-doble');
    // Muestra la variante `key`: precio, stock, botón, cinta y foto.
    function aplicar(key) {
      var v = P[key]; if (!v) return;
      base.p = v.p;
      var st = $('[data-stock-txt]', det); if (st) { st.textContent = v.st || ''; st.className = 'stock ' + (v.cl || 'ok'); st.hidden = !v.st; }
      var bt = $('[data-boton-agregar]', det); if (bt) { bt.setAttribute('data-id', key); bt.disabled = !!v.sin; bt.textContent = v.sin ? 'Sin stock' : 'Agregar al pedido'; }
      var cinta = $('[data-cinta]', det); if (cinta) cinta.hidden = !(base.mv === 'color' ? v.cs : base.sin);
      var gal = $('[data-galeria]', det), escena = gal && $('[data-escenario]', gal);
      if (escena && base.mv === 'color') {
        if (v.fv) {
          escena.textContent = ''; var im = el('img'); im.src = v.fv; im.alt = base.n; im.setAttribute('data-zoom', ''); escena.appendChild(im);
          $$('.mini', gal).forEach(function (m) { m.classList.remove('on'); });
        } else {
          var m0 = $('.mini', gal);
          if (m0 && m0.getAttribute('data-g') === 'foto') m0.click();
          else if (base.f) { escena.textContent = ''; var ib = el('img'); ib.src = base.f; ib.alt = base.n; ib.setAttribute('data-zoom', ''); escena.appendChild(ib); }
          else { escena.textContent = ''; escena.appendChild(el('span', 'sinfoto', 'Sin foto')); }
        }
      }
      var pe = $('[data-precio="' + pid + '"]', det);
      if (hayOfertas()) decorarOfertas(); else if (pe) pe.textContent = plata(v.p);
    }
    function marcar(b, on, sin) {
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (sin !== undefined) {
        b.classList.toggle('sin', sin);
        var sm = $('small', b);
        if (sin && !b.classList.contains('con-foto')) { if (!sm) { sm = document.createElement('small'); sm.textContent = 'Sin stock'; b.appendChild(sm); } }
        else if (sm) sm.parentNode.removeChild(sm);
      }
    }
    if (!doble) {
      box.addEventListener('click', function (ev) {
        var b = ev.target.closest('.var'); if (!b || !box.contains(b)) return;
        var key = pid + ':' + b.getAttribute('data-var'), v = P[key]; if (!v) return;
        $$('.var', box).forEach(function (x) { marcar(x, x === b); });
        var nom = $('[data-var-nombre]', box); if (nom) nom.textContent = v.vn;
        aplicar(key);
      });
      var on0 = $('.var.on', box); if (on0 && P[pid + ':' + on0.getAttribute('data-var')]) base.p = P[pid + ':' + on0.getAttribute('data-var')].p;
      return;
    }
    // Dos atributos: filas[0] es la principal (el color) y filas[1] la secundaria (el talle).
    var filas = $$('.vars-fila', box), kp = filas[0].getAttribute('data-k'), ks = filas[1].getAttribute('data-k');
    function val(x, k) { return k === '2' ? x.v2 : x.v1; }
    function iguales(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
    function variantes() { return (base.vs || []).map(function (k) { return { key: k, d: P[k] }; }); }
    function elegida(f) { var on = $('.var.on', f); return on ? on.getAttribute('data-val') : ''; }
    function buscar(vp, vsx) { var r = variantes().filter(function (x) { return iguales(val(x.d, kp), vp) && iguales(val(x.d, ks), vsx); }); return r.length ? r[0] : null; }
    function actualizar(vp, vsx) {
      var cur = buscar(vp, vsx); if (!cur) return;
      filas.forEach(function (f) {
        var k = f.getAttribute('data-k'), activo = k === kp ? vp : vsx;
        $$('.var', f).forEach(function (b) {
          var valor = b.getAttribute('data-val'), sin;
          if (k === ks) { var c = buscar(vp, valor); sin = !c || !!c.d.sin; }
          marcar(b, iguales(valor, activo), k === ks ? sin : undefined);
        });
        var t = $('[data-var-val]', f); if (t) t.textContent = k === kp ? cur.d['v' + kp] : cur.d['v' + ks];
      });
      aplicar(cur.key);
    }
    box.addEventListener('click', function (ev) {
      var b = ev.target.closest('.var'); if (!b || !box.contains(b)) return;
      var k = b.getAttribute('data-k'), valor = b.getAttribute('data-val');
      var vp = elegida(filas[0]), vsx = elegida(filas[1]);
      if (k === kp) {
        // Cambió el color: si ese color tiene el talle elegido con stock se mantiene; si no, el primer talle con stock (o el primero).
        var delColor = variantes().filter(function (x) { return iguales(val(x.d, kp), valor); });
        var pick = delColor.filter(function (x) { return iguales(val(x.d, ks), vsx) && !x.d.sin; })[0] || delColor.filter(function (x) { return !x.d.sin; })[0] || delColor.filter(function (x) { return iguales(val(x.d, ks), vsx); })[0] || delColor[0];
        if (!pick) return;
        actualizar(valor, val(pick.d, ks));
      } else {
        if (!buscar(vp, valor)) return;
        actualizar(vp, valor);
      }
    });
    var ini = buscar(elegida(filas[0]), elegida(filas[1])); if (ini) base.p = ini.d.p;
  });

  /* ---------- Ofertas en tarjetas, ficha y banda ---------- */
  function pctTxt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
  function decorarOfertas() {
    var vigentes = {}, hubo = false, ahora = hayOfertas() ? U.ahoraEnArgentina() : null;
    $$('[data-precio]').forEach(function (pe) {
      var id = pe.getAttribute('data-precio'), p = P[id]; if (!p) return;
      var of = ahora ? U.ofertaParaProducto(prodOferta(id), OF, ahora, HG, 'tienda') : null;
      var card = pe.closest('.card'), det = $('[data-of-detalle="' + id + '"]', card || document);
      var contFoto = card ? $('.foto', card) : ($('.detalle .galeria') || $('.detalle .foto'));
      $$('.etq-of', card || document).forEach(function (x) { if (!card ? x.getAttribute('data-id') === id : true) x.parentNode.removeChild(x); });
      if (card) { if (of) card.setAttribute('data-of', '1'); else card.removeAttribute('data-of'); }
      pe.textContent = '';
      if (of && of.precioNuevo) {
        pe.appendChild(el('s', 'p-ant', plata(of.precioAnterior))); pe.appendChild(document.createTextNode(' ')); pe.appendChild(el('span', 'p-nuevo', plata(of.precioNuevo)));
      } else pe.appendChild(document.createTextNode(plata(p.p)));
      if (det) { det.textContent = of && of.detalle ? '🏷 ' + of.detalle : ''; det.hidden = !(of && of.detalle); }
      if (of) {
        hubo = true; vigentes[of.oferta.id] = of.texto;
        if (contFoto) { var tg = el('span', 'etq-of', of.texto); tg.setAttribute('data-id', id); contFoto.appendChild(tg); }
      }
    });
    var banda = $('#banda-ofertas'), chip = $('.cat-ofertas');
    var textos = Object.keys(vigentes).map(function (k) { return vigentes[k]; }).filter(function (x, i, arr) { return arr.indexOf(x) === i; });
    var hayVis = !!$('.card[data-of]');
    if (banda) { banda.hidden = !hayVis; var tx = $('#banda-ofertas-txt'); if (tx) tx.textContent = textos.slice(0, 3).join(' · '); }
    if (chip) chip.hidden = !hayVis;
    var opO = sel && sel.querySelector('option[value="__ofertas"]'); if (opO) opO.hidden = !hayVis;
    if (!hayVis && soloOfertas) setFiltro('', false); else if (soloOfertas) filtrar();
    pintarContador();
    if (panel && panel.classList.contains('abierto') && vista === 'carrito') pintarPanel();
  }
  if (hayOfertas()) { decorarOfertas(); setInterval(decorarOfertas, 60000); }

  // Barra superior con varios mensajes: en pantallas chicas rota de a uno.
  var msj = $$('.mod-barra span');
  if (msj.length > 1) { var mi = 0; msj[0].classList.add('on'); setInterval(function () { msj[mi].classList.remove('on'); mi = (mi + 1) % msj.length; msj[mi].classList.add('on'); }, 4000); } else if (msj.length) msj[0].classList.add('on');

  pintarContador();
})();
