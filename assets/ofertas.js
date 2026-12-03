// GENERADO desde be/src/services/ofertasCalculo.js — no editar acá (se regenera con: node scripts/generar-ofertas-web.js).
(function () {
var module = { exports: {} };
'use strict';
// Cálculo de ofertas. Es código puro (sin base de datos): lo usa el servidor, y una copia idéntica (pw/src/utils/ofertasCalculo.js)
// la pantalla de facturación. Hay una prueba que compara las dos. La tienda en la nube tiene su propia versión chica (tienda.js).
//
// Tipos de oferta:
//   precio  → precio de oferta (por producto, con precio final fijo, o con un % de descuento)
//   dia     → % de descuento a un producto / rubro / subrubro / todo, normalmente con días y horario
//   nxm     → "lleva N, paga M" (2 x 1, 3 x 2…) sobre unidades del mismo producto
//   segunda → la 2ª unidad (4ª, 6ª…) del mismo producto con un % de descuento
// Si un producto entra en más de una oferta, se aplica la que más le conviene al cliente (no se suman).

const ZONA = 'America/Argentina/Buenos_Aires';
const DIAS_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_LARGO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIA_DE = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
const redondear = (n, d = 6) => Math.round(n * 10 ** d) / 10 ** d;
const fmtPct = (n) => String(redondear(Number(n), 2)).replace('.', ',');
const dia10 = (f) => (f ? String(f).slice(0, 10) : '');

function aMinutos(t) {
  if (t === null || t === undefined || t === '') return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

// Hora de Argentina ahora (o en el instante dado): { fecha: 'YYYY-MM-DD', dow: 0..6, min: minutos desde las 00:00 }
function ahoraEnArgentina(ms = Date.now()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const g = (t) => partes.find((p) => p.type === t)?.value;
  return { fecha: `${g('year')}-${g('month')}-${g('day')}`, dow: DIA_DE[g('weekday')] ?? 0, min: Number(g('hour')) * 60 + Number(g('minute')) };
}

function enVentana(desde, hasta, min) {
  const d = aMinutos(desde);
  const h = aMinutos(hasta);
  if (d === null || h === null || d === h) return true;
  return d < h ? min >= d && min <= h : min >= d || min <= h; // si "hasta" es menor, cruza la medianoche
}

// ¿Cuál es la situación de la oferta respecto de las fechas? ('pausada' | 'vencida' | 'programada' | 'activa')
function estadoOferta(o, ahora) {
  if (o.activa === false) return 'pausada';
  const desde = dia10(o.fecha_desde);
  const hasta = dia10(o.fecha_hasta);
  if (hasta && hasta < ahora.fecha) return 'vencida';
  if (desde && desde > ahora.fecha) return 'programada';
  return 'activa';
}

// ¿Vale en este momento? (fechas, día de la semana, horario de la oferta y horario general de todas las ofertas)
function ofertaVigente(o, ahora, horarioGeneral) {
  if (estadoOferta(o, ahora) !== 'activa') return false;
  const dias = Array.isArray(o.dias) ? o.dias.map(Number) : [];
  if (dias.length && !dias.includes(ahora.dow)) return false;
  if (!enVentana(o.hora_desde, o.hora_hasta, ahora.min)) return false;
  if (horarioGeneral && horarioGeneral.activo && !enVentana(horarioGeneral.desde, horarioGeneral.hasta, ahora.min)) return false;
  return true;
}

function aplicaAProducto(o, p) {
  if (!p) return false;
  if ((o.excluidos || []).some((x) => Number(x) === Number(p.id))) return false;
  switch (o.alcance) {
    case 'productos': return (o.productos || []).some((x) => Number(x.producto_id) === Number(p.id));
    case 'rubro': return !!o.rubro && norm(p.categoria) === norm(o.rubro);
    case 'subrubro': return !!o.subrubro && norm(p.subrubro) === norm(o.subrubro) && (!o.rubro || norm(p.categoria) === norm(o.rubro));
    case 'todo': return true;
    default: return false;
  }
}

// % de descuento que le toca a un producto en una oferta de tipo precio / dia (por precio final fijo o por % general).
function pctDePrecio(o, p) {
  const fila = (o.productos || []).find((x) => Number(x.producto_id) === Number(p.id));
  const precioFinal = Number(p.precio_final);
  if (fila && fila.precio_oferta !== null && fila.precio_oferta !== undefined && fila.precio_oferta !== '' && precioFinal > 0) {
    return Math.min(100, Math.max(0, (1 - Number(fila.precio_oferta) / precioFinal) * 100));
  }
  return Number(o.descuento_pct) || 0;
}

function textoOferta(o, pct) {
  if (o.tipo === 'nxm') return o.etiqueta || `${o.lleva} x ${o.paga}`;
  if (o.tipo === 'segunda') return o.etiqueta || `2ª unidad -${fmtPct(o.descuento_pct)}%`;
  if (o.tipo === 'dia') return o.etiqueta || `${o.nombre} -${fmtPct(pct)}%`;
  return o.etiqueta || `Oferta -${fmtPct(pct)}%`;
}

// Reparte unidades con descuento entre las filas del mismo producto: las últimas unidades son las que llevan el descuento.
function repartir(filas, unidades, pctUnidad) {
  let resto = unidades;
  const pct = filas.map(() => 0);
  for (let i = filas.length - 1; i >= 0 && resto > 1e-9; i--) {
    const toma = Math.min(filas[i].cantidad, resto);
    pct[i] = (toma / filas[i].cantidad) * pctUnidad;
    resto -= toma;
  }
  return pct;
}

// Qué descuento le daría la oferta a un grupo de filas del mismo producto: { pct: [por fila], ahorro, texto }
function evaluar(o, p, filas) {
  const unidades = filas.reduce((a, f) => a + f.cantidad, 0);
  let pct;
  if (o.tipo === 'nxm') {
    const lleva = Number(o.lleva) || 2;
    const paga = Math.min(Number(o.paga) || 0, lleva - 1);
    const gratis = Math.floor(unidades / lleva + 1e-9) * (lleva - paga);
    pct = repartir(filas, gratis, 100);
  } else if (o.tipo === 'segunda') {
    pct = repartir(filas, Math.floor(unidades / 2 + 1e-9), Number(o.descuento_pct) || 0);
  } else {
    const d = pctDePrecio(o, p);
    pct = filas.map(() => d);
  }
  const ahorro = filas.reduce((a, f, i) => a + f.cantidad * f.precio * (pct[i] / 100), 0);
  const pctMax = Math.max(0, ...pct);
  return { pct, ahorro, texto: textoOferta(o, o.tipo === 'precio' || o.tipo === 'dia' ? pctMax : pctMax) };
}

// items: [{ producto_id, cantidad, precio, saltear }]  →  por cada ítem null o { pct, texto, oferta_id }
// productosPorId: Map o objeto { id: { id, categoria, subrubro, precio_final } }.
function calcularOfertas(items, ofertas, productosPorId, ahora, horarioGeneral, canal = 'facturacion') {
  const salida = items.map(() => null);
  const prod = (id) => (productosPorId instanceof Map ? productosPorId.get(Number(id)) ?? productosPorId.get(String(id)) : productosPorId[id]);
  const vigentes = (ofertas || []).filter(
    (o) => (canal === 'tienda' ? o.en_tienda !== false : o.en_facturacion !== false) && ofertaVigente(o, ahora, horarioGeneral)
  );
  if (!vigentes.length) return salida;
  const grupos = new Map();
  items.forEach((it, i) => {
    const cantidad = Number(it.cantidad);
    const precio = Number(it.precio);
    if (!it.producto_id || it.saltear || !(cantidad > 0) || !(precio >= 0)) return;
    const k = String(it.producto_id);
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push({ i, cantidad, precio });
  });
  for (const [k, filas] of grupos) {
    const p = prod(k);
    if (!p) continue;
    let mejor = null;
    for (const o of vigentes) {
      if (!aplicaAProducto(o, p)) continue;
      const r = evaluar(o, p, filas);
      if (r.ahorro > 0 && (!mejor || r.ahorro > mejor.r.ahorro + 1e-9)) mejor = { o, r };
    }
    if (!mejor) continue;
    filas.forEach((f, idx) => {
      const pct = redondear(mejor.r.pct[idx], 6);
      if (pct > 0) salida[f.i] = { pct, texto: mejor.r.texto, oferta_id: mejor.o.id };
    });
  }
  return salida;
}

// Para la tienda: la mejor oferta vigente de un producto, mirando una sola unidad (ficha / tarjeta).
// → null o { oferta, tipo, texto, detalle, pct, precioAnterior, precioNuevo }
function ofertaParaProducto(p, ofertas, ahora, horarioGeneral, canal = 'tienda') {
  let mejor = null;
  for (const o of ofertas || []) {
    if ((canal === 'tienda' ? o.en_tienda === false : o.en_facturacion === false) || !ofertaVigente(o, ahora, horarioGeneral) || !aplicaAProducto(o, p)) continue;
    let eq;
    if (o.tipo === 'nxm') eq = ((Number(o.lleva) - Math.min(Number(o.paga), Number(o.lleva) - 1)) / Number(o.lleva)) * 100;
    else if (o.tipo === 'segunda') eq = (Number(o.descuento_pct) || 0) / 2;
    else eq = pctDePrecio(o, p);
    if (eq > 0 && (!mejor || eq > mejor.eq)) mejor = { o, eq };
  }
  if (!mejor) return null;
  const { o } = mejor;
  const precio = Number(p.precio_final) || 0;
  const pct = o.tipo === 'precio' || o.tipo === 'dia' ? pctDePrecio(o, p) : 0;
  const dinero = (n) => `$${Math.round(n).toLocaleString('es-AR')}`;
  let detalle = '';
  if (o.tipo === 'nxm') detalle = `Llevás ${o.lleva}, pagás ${Math.min(Number(o.paga), Number(o.lleva) - 1)}`;
  if (o.tipo === 'segunda') detalle = `La 2ª unidad a ${dinero(precio * (1 - (Number(o.descuento_pct) || 0) / 100))}`;
  return {
    oferta: o,
    tipo: o.tipo,
    texto: textoOferta(o, pct),
    detalle,
    pct: redondear(pct, 4),
    precioAnterior: pct > 0 ? precio : null,
    precioNuevo: pct > 0 ? redondear(precio * (1 - pct / 100), 2) : null,
  };
}

// Texto corto de cuándo vale: "Vie y Sáb · 18:00 a 22:00 · del 01/12 al 31/12"
function descripcionCuando(o) {
  const dias = (Array.isArray(o.dias) ? o.dias.map(Number) : []).filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  const partes = [];
  if (!dias.length || dias.length === 7) partes.push('Todos los días');
  else if (dias.length === 1) partes.push(DIAS_LARGO[dias[0]][0].toUpperCase() + DIAS_LARGO[dias[0]].slice(1));
  else partes.push(dias.map((d) => DIAS_CORTO[d]).join(dias.length === 2 ? ' y ' : ', '));
  const d = aMinutos(o.hora_desde);
  const h = aMinutos(o.hora_hasta);
  if (d !== null && h !== null && !(d === 0 && h >= 23 * 60 + 59)) partes.push(`${String(o.hora_desde).slice(0, 5)} a ${String(o.hora_hasta).slice(0, 5)}`);
  const f = (x) => `${dia10(x).slice(8, 10)}/${dia10(x).slice(5, 7)}`;
  if (o.fecha_desde && o.fecha_hasta) partes.push(`${f(o.fecha_desde)} al ${f(o.fecha_hasta)}`);
  else if (o.fecha_hasta) partes.push(`hasta ${f(o.fecha_hasta)}`);
  else if (o.fecha_desde) partes.push(`desde ${f(o.fecha_desde)}`);
  return partes.join(' · ');
}

module.exports = {
  ZONA, aMinutos, enVentana, ahoraEnArgentina, estadoOferta, ofertaVigente, aplicaAProducto, pctDePrecio, textoOferta,
  calcularOfertas, ofertaParaProducto, descripcionCuando,
};

window.UNIofertas = module.exports;
})();
