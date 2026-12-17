/* Panel de administración GRIP SPORTS — actualización integral:
   Estadísticas, Ofertas programadas, Cupones, Avisos (notificaciones) y Carritos abandonados.
   Usa solo las funciones que expone admin.js (window.GSAdmin); no tiene acceso al token.
   Todo el contenido dinámico se inserta con textContent / atributos (nunca innerHTML).
   Todas las reglas (precios, fechas, cupones) las decide y vuelve a validar el servidor. */
(function () {
  "use strict";
  var G = window.GSAdmin;
  if (!G) return;
  var $ = G.$, el = G.el, append = G.append, clear = G.clear, setMsg = G.setMsg, badge = G.badge, api = G.api;
  var TZ = "America/Argentina/Buenos_Aires";
  var SECTIONS = { estadisticas: 1, ofertas: 1, cupones: 1, avisos: 1, carritos: 1, seo: 1 };
  var box = null, current = null, req = 0, pollTimer = null;

  function money(n) { return G.fmtMoney(n); }
  function when(v) { var d = new Date(v); return isNaN(d.getTime()) ? "—" : d.toLocaleString("es-AR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }); }
  // Los <input type="datetime-local"> se interpretan como hora de Argentina (UTC-3, sin horario de verano).
  function toIso(local) { return local ? local + ":00-03:00" : ""; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function argToday() { var d = new Date(Date.now() - 3 * 3600 * 1000); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function argDay(offset) { var d = new Date(Date.now() - 3 * 3600 * 1000 - offset * 86400000); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); }
  function field(label, input, id) { var w = el("div", "form-row"); var l = el("label", "", label); l.setAttribute("for", id); input.id = id; append(w, l, input); return w; }
  function input(type, ph) { var i = el("input"); i.type = type; if (ph) i.placeholder = ph; i.autocomplete = "off"; return i; }
  function pageHead(title, sub) { var c = el("div", "card"); append(c, el("h1", "", title)); if (sub) append(c, el("p", "muted", sub)); return c; }
  function failMsg(node, r, fallback) { setMsg(node, (r && r.data && r.data.error) || fallback, true); }
  function net(node) { setMsg(node, "No se pudo conectar con el servidor. Probá de nuevo.", true); }
  var NS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, text) { var n = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (text !== undefined) n.textContent = text; return n; }

  // ---------- navegación ----------
  window.GSGrowth = {
    handles: function (h) { return !!SECTIONS[h]; },
    show: function (h) {
      box = $("view-growth"); current = h; clear(box); req++;
      if (h === "estadisticas") viewStats();
      else if (h === "ofertas") viewOffers();
      else if (h === "cupones") viewCoupons();
      else if (h === "avisos") viewNotifs();
      else if (h === "carritos") viewCarts();
      else if (h === "seo" && window.GSSeo) window.GSSeo.show(box);
    },
    startPolling: startPolling
  };

  // =====================================================================
  // ESTADÍSTICAS
  // =====================================================================
  var statsState = { from: null, to: null, group: "", preset: "30" };
  function viewStats() {
    var head = pageHead("Estadísticas de ventas", "Solo suman las ventas cobradas: Mercado Pago aprobado o transferencia confirmada. Los pedidos impagos, pendientes, rechazados o cancelados no cuentan como ingresos.");
    var bar = el("div", "filters");
    var presets = [["hoy", "Hoy", 0], ["7", "7 días", 6], ["30", "30 días", 29], ["mes", "Este mes", -1], ["90", "90 días", 89], ["365", "12 meses", 364]];
    var pbtns = [];
    presets.forEach(function (p) {
      var b = el("button", "btn btn-small btn-ghost", p[1]); b.type = "button"; b.dataset.preset = p[0]; pbtns.push(b);
      b.addEventListener("click", function () {
        statsState.preset = p[0]; statsState.to = argToday();
        statsState.from = p[0] === "mes" ? argToday().slice(0, 8) + "01" : argDay(p[2]);
        iFrom.value = statsState.from; iTo.value = statsState.to; load();
      });
      bar.appendChild(b);
    });
    var iFrom = input("date"), iTo = input("date");
    var sGroup = el("select"); [["", "Agrupar: automático"], ["day", "Por día"], ["week", "Por semana"], ["month", "Por mes"]].forEach(function (g) { var o = el("option", "", g[1]); o.value = g[0]; sGroup.appendChild(o); });
    var go = el("button", "btn btn-small", "Ver período"); go.type = "button";
    var rangeRow = el("div", "filters");
    append(rangeRow, field("Desde", iFrom, "st-from"), field("Hasta", iTo, "st-to"), field("Agrupación", sGroup, "st-group"), go);
    append(head, bar, rangeRow);
    var msg = el("p", "msg"); msg.hidden = true; msg.id = "st-msg"; append(head, msg);
    append(box, head);
    var out = el("div", ""); out.id = "st-out"; append(box, out);
    if (!statsState.from) { statsState.to = argToday(); statsState.from = argDay(29); }
    iFrom.value = statsState.from; iTo.value = statsState.to; sGroup.value = statsState.group;
    go.addEventListener("click", function () { statsState.from = iFrom.value; statsState.to = iTo.value; statsState.group = sGroup.value; statsState.preset = ""; load(); });
    sGroup.addEventListener("change", function () { statsState.from = iFrom.value; statsState.to = iTo.value; statsState.group = sGroup.value; statsState.preset = ""; load(); });

    function load() {
      var my = ++req; setMsg(msg, "Calculando…", "ok"); pbtns.forEach(function (b) { b.disabled = true; });
      var qs = "?from=" + encodeURIComponent(statsState.from || "") + "&to=" + encodeURIComponent(statsState.to || "") + (statsState.group ? "&group=" + statsState.group : "");
      api("/admin/stats" + qs).then(function (r) {
        pbtns.forEach(function (b) { b.disabled = false; });
        if (my !== req || current !== "estadisticas") return;
        if (G.handleExpired(r)) return;
        if (!r.ok) { failMsg(msg, r, "No se pudieron calcular las estadísticas."); return; }
        setMsg(msg, "", false); renderStats(out, r.data);
      }).catch(function () { pbtns.forEach(function (b) { b.disabled = false; }); if (my === req) net(msg); });
    }
    load();
  }

  function kpi(label, value, sub) { var c = el("div", "kpi"); append(c, el("div", "kpi-label", label), el("div", "kpi-value", value)); if (sub) append(c, el("div", "kpi-sub", sub)); return c; }
  var GROUP_LABEL = { day: "día", week: "semana", month: "mes" };
  function bucketLabel(key, group) {
    if (group === "month") { var p = key.split("-"); return ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][Number(p[1]) - 1] + " " + p[0].slice(2); }
    var q = key.split("-"); return (group === "week" ? "sem " : "") + q[2] + "/" + q[1];
  }

  function barChart(series, group, field, fmt, title) {
    var W = 720, H = 220, L = 52, B = 30, T = 14, R = 8;
    var max = 0; series.forEach(function (s) { if (s[field] > max) max = s[field]; });
    var wrap = el("div", "chart"); wrap.setAttribute("role", "img"); wrap.setAttribute("aria-label", title);
    var s = svg("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", preserveAspectRatio: "xMidYMid meet" });
    var niceMax = max <= 0 ? 1 : max;
    for (var i = 0; i <= 4; i++) {
      var y = T + (H - T - B) * (1 - i / 4);
      s.appendChild(svg("line", { x1: L, x2: W - R, y1: y, y2: y, class: "grid" }));
      s.appendChild(svg("text", { x: L - 6, y: y + 4, class: "axis", "text-anchor": "end" }, fmt(niceMax * i / 4, true)));
    }
    var n = series.length, bw = (W - L - R) / Math.max(n, 1), step = Math.ceil(n / 12);
    series.forEach(function (d, idx) {
      var h = (H - T - B) * (d[field] / niceMax), x = L + idx * bw + bw * 0.12, y2 = H - B - h;
      var r = svg("rect", { x: x, y: y2, width: Math.max(bw * 0.76, 1), height: Math.max(h, d[field] > 0 ? 1 : 0), class: "bar" });
      r.appendChild(svg("title", {}, bucketLabel(d.key, group) + ": " + fmt(d[field], false)));
      s.appendChild(r);
      if (idx % step === 0) s.appendChild(svg("text", { x: x + bw * 0.38, y: H - 10, class: "axis", "text-anchor": "middle" }, bucketLabel(d.key, group)));
    });
    wrap.appendChild(s); return wrap;
  }
  function shortMoney(n, axis) { return axis ? (n >= 1e6 ? (n / 1e6).toFixed(1) + " M" : n >= 1e3 ? Math.round(n / 1e3) + " k" : String(Math.round(n))) : money(n); }

  function renderStats(out, d) {
    clear(out);
    var t = d.totals, c = d.counts;
    var sum = el("div", "card");
    append(sum, el("h2", "", "Resumen del período"), el("p", "muted", d.range.from + " al " + d.range.to + " (" + d.range.days + " días) · " + d.rules));
    var grid = el("div", "kpis"); grid.id = "st-kpis";
    append(grid, kpi("Facturación", money(t.revenue), "Productos " + money(t.productsRevenue) + " + envíos " + money(t.shippingRevenue)), kpi("Ventas cobradas", String(t.paidOrders), "Ticket promedio " + money(t.avgTicket)),
      kpi("Unidades vendidas", String(t.units)), kpi("Pendientes de pago", String(c.pending), money(d.pendingAmount) + " sin cobrar" + (d.pendingTransfers ? " · " + d.pendingTransfers + " transferencia(s) por confirmar" : "")));
    append(sum, grid);
    var st = el("div", "kpis");
    append(st, kpi("Pedidos pagados", String(c.paid)), kpi("Pedidos completados", String(c.completed), "pagados y entregados"), kpi("Cancelados / rechazados", c.cancelled + " / " + c.rejected), kpi("Pedidos totales", String(c.totalOrders), "creados en el período"));
    append(sum, st);
    var ul = el("ul", "plain");
    var s = d.summary;
    ul.appendChild(el("li", "", s.bestPeriod ? "Mejor " + GROUP_LABEL[d.group] + ": " + bucketLabel(s.bestPeriod.key, d.group) + " con " + money(s.bestPeriod.revenue) + " (" + s.bestPeriod.orders + " venta(s))." : "Todavía no hay ventas cobradas en este período."));
    if (s.topProduct) ul.appendChild(el("li", "", "Producto más vendido: " + s.topProduct.name + " (" + s.topProduct.units + " u.)."));
    ul.appendChild(el("li", "", s.unsoldProducts + " producto(s) activo(s) sin ventas en el período."));
    ul.appendChild(el("li", "", "Stock hoy: " + s.lowStock + " variante(s) con poco stock y " + s.outOfStock + " sin stock."));
    var disc = t.transferDiscounts > 0 ? "Descuentos por transferencia otorgados: " + money(t.transferDiscounts) + "." : null; if (disc) ul.appendChild(el("li", "", disc));
    append(sum, ul); append(out, sum);

    var ch = el("div", "card"); append(ch, el("h2", "", "Evolución de las ventas (por " + GROUP_LABEL[d.group] + ")"));
    append(ch, barChart(d.series, d.group, "revenue", shortMoney, "Facturación por " + GROUP_LABEL[d.group]));
    append(ch, el("h3", "", "Cantidad de ventas"), barChart(d.series, d.group, "orders", function (n) { return String(Math.round(n * 10) / 10).replace(/\.0$/, ""); }, "Ventas por " + GROUP_LABEL[d.group]));
    append(out, ch);

    var mt = el("div", "card"); append(mt, el("h2", "", "Medios de pago"));
    var tw = el("div", "table-wrap"), tb = el("table"); var hd = el("tr"); ["Medio", "Pedidos creados", "Ventas cobradas", "Facturación"].forEach(function (h) { hd.appendChild(el("th", "", h)); });
    append(tb, el("thead", "", ""), el("tbody")); tb.firstChild.appendChild(hd);
    d.methods.forEach(function (m) { var tr = el("tr"); [m.method === "mercadopago" ? "Mercado Pago" : "Transferencia", String(m.created), String(m.paidOrders), money(m.revenue)].forEach(function (x) { tr.appendChild(el("td", "", x)); }); tb.lastChild.appendChild(tr); });
    append(tw, tb); append(mt, tw); append(out, mt);

    function prodTable(title, rows, note) {
      var c2 = el("div", "card"); append(c2, el("h2", "", title)); if (note) append(c2, el("p", "muted", note));
      var w = el("div", "table-wrap"), tbl = el("table"), h2 = el("tr"); ["Producto", "Unidades", "Facturación"].forEach(function (x) { h2.appendChild(el("th", "", x)); });
      var th = el("thead"); th.appendChild(h2); var tbd = el("tbody");
      if (!rows.length) { var e = el("tr"); var td = el("td", "", "Sin datos en este período."); td.colSpan = 3; e.appendChild(td); tbd.appendChild(e); }
      rows.forEach(function (r) { var tr = el("tr"); [r.name, String(r.units), money(r.revenue)].forEach(function (x, i) { var td = el("td", "", x); if (i === 0) td.style.cssText = "white-space:normal"; tr.appendChild(td); }); tbd.appendChild(tr); });
      append(tbl, th, tbd); append(w, tbl); append(c2, w); return c2;
    }
    append(out, prodTable("Productos más vendidos", d.topProducts), prodTable("Productos con menos ventas", d.bottomProducts, "Incluye los productos activos que no vendieron nada en el período."));
  }

  // =====================================================================
  // OFERTAS PROGRAMADAS
  // =====================================================================
  var STATE_KIND = { activa: "ok", programada: "info", finalizada: "", cancelada: "bad", vigente: "ok", vencido: "", agotado: "warn", desactivado: "bad", reservado: "warn" };
  function viewOffers() {
    var head = pageHead("Ofertas programadas", "Elegí un producto, el precio de oferta y cuándo empieza y termina. La oferta se activa y se termina sola; el precio habitual nunca se modifica. Mientras está vigente la tienda muestra el precio anterior tachado y la etiqueta “Oferta”. Horario de Argentina.");
    var form = el("form"); form.noValidate = true;
    var sProd = el("select"); var o0 = el("option", "", "Elegí un producto…"); o0.value = ""; sProd.appendChild(o0);
    var iPrice = input("text", "Ej: 15000"); iPrice.inputMode = "decimal";
    var iStart = input("datetime-local"), iEnd = input("datetime-local");
    var info = el("p", "hint"); var prices = {};
    sProd.addEventListener("change", function () { var p = prices[sProd.value]; info.textContent = p ? "Precio habitual actual: " + money(p) : ""; });
    append(form, field("Producto", sProd, "of-prod"), info, field("Precio de oferta ($)", iPrice, "of-price"), field("Inicio", iStart, "of-start"), field("Fin", iEnd, "of-end"));
    var save = el("button", "btn", "Programar oferta"); save.type = "submit"; save.id = "of-save"; append(form, save);
    var msg = el("p", "msg"); msg.hidden = true; msg.id = "of-msg"; append(form, msg); append(head, form); append(box, head);
    var list = el("div", "card"); list.id = "of-list"; append(box, list);
    var my = req;
    api("/admin/products").then(function (r) {
      if (my !== req || !r.ok) return;
      (r.data.products || []).forEach(function (p) { if (p.active === false) return; prices[p.id] = p.price; var o = el("option", "", p.name + " — " + money(p.price)); o.value = p.id; sProd.appendChild(o); });
    });
    function refresh() {
      api("/admin/offers").then(function (r) {
        if (my !== req) return; if (G.handleExpired(r)) return; clear(list);
        append(list, el("h2", "", "Ofertas"));
        if (!r.ok) { append(list, el("p", "msg error", (r.data && r.data.error) || "No se pudieron cargar las ofertas.")); return; }
        if (!r.data.offers.length) { append(list, el("p", "muted", "Todavía no hay ofertas.")); return; }
        var w = el("div", "table-wrap"), tb = el("table"), hd = el("tr");
        ["Producto", "Precio habitual", "Oferta", "Desde", "Hasta", "Estado", ""].forEach(function (h) { hd.appendChild(el("th", "", h)); });
        var th = el("thead"); th.appendChild(hd); var tbd = el("tbody");
        r.data.offers.forEach(function (o) {
          var tr = el("tr"); var pn = el("td", "", o.productName); pn.style.cssText = "white-space:normal";
          tr.appendChild(pn);
          tr.appendChild(el("td", "", money(o.originalPrice)));
          tr.appendChild(el("td", "", money(o.offerPrice) + " (−" + Math.round((1 - o.offerPrice / o.originalPrice) * 100) + "%)"));
          tr.appendChild(el("td", "", when(o.startsAt))); tr.appendChild(el("td", "", when(o.endsAt)));
          var st = el("td"); st.appendChild(badge(o.state, STATE_KIND[o.state])); tr.appendChild(st);
          var act = el("td");
          if (o.state === "activa" || o.state === "programada") {
            var b = el("button", "btn btn-small btn-ghost", o.state === "activa" ? "Terminar ahora" : "Cancelar"); b.type = "button";
            b.addEventListener("click", function () {
              if (!window.confirm("¿" + b.textContent + " la oferta de “" + o.productName + "”?\n\nEl producto vuelve a su precio habitual (" + money(o.originalPrice) + ").")) return;
              b.disabled = true;
              api("/admin/offers/" + o.id + "/cancel", { method: "POST", body: {} }).then(function (r2) { if (G.handleExpired(r2)) return; if (!r2.ok) { b.disabled = false; failMsg(msg, r2, "No se pudo cancelar."); return; } setMsg(msg, "Oferta cancelada. El precio habitual ya rige.", "ok"); refresh(); }).catch(function () { b.disabled = false; net(msg); });
            });
            act.appendChild(b);
          }
          tr.appendChild(act); tbd.appendChild(tr);
        });
        append(tb, th, tbd); append(w, tb); append(list, w);
      }).catch(function () { if (my === req) { clear(list); append(list, el("p", "msg error", "No se pudo conectar con el servidor.")); } });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!sProd.value) { setMsg(msg, "Elegí un producto.", true); return; }
      if (!iStart.value || !iEnd.value) { setMsg(msg, "Completá inicio y fin.", true); return; }
      var price = iPrice.value.trim().replace(",", ".");
      var q = "¿Programar la oferta?\n\n" + sProd.options[sProd.selectedIndex].text + "\nPrecio de oferta: " + money(Number(price)) + "\nDesde: " + iStart.value.replace("T", " ") + "\nHasta: " + iEnd.value.replace("T", " ") + " (hora de Argentina)";
      if (!window.confirm(q)) return;
      save.disabled = true;
      api("/admin/offers", { method: "POST", body: { productId: sProd.value, offerPrice: price, startsAt: toIso(iStart.value), endsAt: toIso(iEnd.value) } }).then(function (r) {
        save.disabled = false; if (G.handleExpired(r)) return;
        if (!r.ok) { failMsg(msg, r, "No se pudo programar la oferta."); return; }
        setMsg(msg, "Oferta programada.", "ok"); iPrice.value = ""; iStart.value = ""; iEnd.value = ""; refresh();
      }).catch(function () { save.disabled = false; net(msg); });
    });
    refresh();
  }

  // =====================================================================
  // CUPONES
  // =====================================================================
  function viewCoupons() {
    var head = pageHead("Cupones de descuento", "El cliente ingresa el código en el carrito. El servidor valida todo (vigencia, usos, mínimo y productos) y calcula el descuento: no se puede manipular desde el navegador. El descuento se aplica sobre los productos; el 10% por transferencia se calcula después, sobre lo que queda. Ningún cupón supera el 90% de los productos. Un uso queda reservado al crear el pedido y se confirma recién cuando el pago está acreditado (Mercado Pago aprobado o transferencia confirmada por vos); si el pedido se rechaza, se cancela o no se paga a tiempo (24 h Mercado Pago, 72 h transferencia), el lugar se libera.");
    var form = el("form"); form.noValidate = true;
    var iCode = input("text", "Ej: VERANO10"); iCode.maxLength = 24; iCode.style.textTransform = "uppercase";
    var sKind = el("select"); [["percent", "Porcentaje (%)"], ["fixed", "Importe fijo ($)"]].forEach(function (k) { var o = el("option", "", k[1]); o.value = k[0]; sKind.appendChild(o); });
    var iVal = input("text", "Ej: 10"); iVal.inputMode = "decimal";
    var iExp = input("datetime-local"), iMax = input("text", "Sin límite"), iMin = input("text", "Sin mínimo"); iMax.inputMode = "numeric"; iMin.inputMode = "decimal";
    var sScope = el("select"); [["all", "Toda la tienda"], ["products", "Solo productos elegidos"]].forEach(function (k) { var o = el("option", "", k[1]); o.value = k[0]; sScope.appendChild(o); });
    var prodBox = el("div", ""); prodBox.hidden = true; var prodSel = el("select"); prodSel.multiple = true; prodSel.size = 8; prodSel.id = "cp-prods";
    append(prodBox, el("p", "hint", "Mantené Ctrl (o Cmd) para elegir varios."), prodSel);
    append(form, field("Código", iCode, "cp-code"), field("Tipo de descuento", sKind, "cp-kind"), field("Valor", iVal, "cp-val"), field("Vencimiento (opcional, hora de Argentina)", iExp, "cp-exp"),
      field("Cantidad máxima de usos (opcional)", iMax, "cp-max"), field("Monto mínimo de compra en $ (opcional)", iMin, "cp-min"), field("Se aplica a", sScope, "cp-scope"), prodBox);
    var save = el("button", "btn", "Crear cupón"); save.type = "submit"; save.id = "cp-save"; append(form, save);
    var msg = el("p", "msg"); msg.hidden = true; msg.id = "cp-msg"; append(form, msg); append(head, form); append(box, head);
    sScope.addEventListener("change", function () { prodBox.hidden = sScope.value !== "products"; });
    sKind.addEventListener("change", function () { iVal.placeholder = sKind.value === "percent" ? "Ej: 10" : "Ej: 2000"; });
    var list = el("div", "card"); list.id = "cp-list"; append(box, list);
    var my = req;
    api("/admin/products").then(function (r) { if (my !== req || !r.ok) return; (r.data.products || []).forEach(function (p) { var o = el("option", "", p.name); o.value = p.id; prodSel.appendChild(o); }); });

    function describe(c) { return c.kind === "percent" ? c.value + "%" : money(c.value); }
    function refresh() {
      api("/admin/coupons").then(function (r) {
        if (my !== req) return; if (G.handleExpired(r)) return; clear(list); append(list, el("h2", "", "Cupones"));
        if (!r.ok) { append(list, el("p", "msg error", (r.data && r.data.error) || "No se pudieron cargar los cupones.")); return; }
        if (!r.data.coupons.length) { append(list, el("p", "muted", "Todavía no hay cupones.")); return; }
        r.data.coupons.forEach(function (c) {
          var card = el("div", "sub-card");
          var top = el("div", "sub-top"); append(top, el("strong", "", c.code), badge(c.state, STATE_KIND[c.state]), el("span", "muted", describe(c) + " de descuento")); append(card, top);
          var lines = [
            "Se aplica a: " + (c.scope === "all" ? "toda la tienda" : c.products.map(function (p) { return p.name; }).join(", ")),
            "Usos confirmados (pago acreditado): " + c.usedCount + (c.maxUses !== null ? " de " + c.maxUses : " (sin límite)") + " · Reservados por pedidos pendientes de pago: " + c.reservedCount + " · Descontado en pedidos pagados: " + money(c.discountTotal),
            "Vence: " + (c.expiresAt ? when(c.expiresAt) : "no vence") + " · Compra mínima: " + (c.minPurchase !== null ? money(c.minPurchase) : "sin mínimo")
          ];
          lines.forEach(function (t) { var p = el("p", "muted", t); p.style.margin = "2px 0"; card.appendChild(p); });
          var acts = el("div", "row");
          var tg = el("button", "btn btn-small btn-ghost", c.active ? "Desactivar" : "Activar"); tg.type = "button";
          tg.addEventListener("click", function () {
            if (!window.confirm("¿" + tg.textContent + " el cupón " + c.code + "?")) return; tg.disabled = true;
            api("/admin/coupons/" + c.id + "/active", { method: "POST", body: { active: !c.active } }).then(function (r2) { if (G.handleExpired(r2)) return; if (!r2.ok) { tg.disabled = false; failMsg(msg, r2, "No se pudo cambiar."); return; } setMsg(msg, "Cupón " + c.code + (c.active ? " desactivado." : " activado."), "ok"); refresh(); }).catch(function () { tg.disabled = false; net(msg); });
          });
          var ed = el("button", "btn btn-small btn-ghost", "Editar límites"); ed.type = "button";
          var editBox = el("div", ""); editBox.hidden = true;
          ed.addEventListener("click", function () { editBox.hidden = !editBox.hidden; });
          var eExp = input("datetime-local"), eMax = input("text", "Sin límite"), eMin = input("text", "Sin mínimo");
          if (c.maxUses !== null) eMax.value = String(c.maxUses); if (c.minPurchase !== null) eMin.value = String(c.minPurchase);
          var eSave = el("button", "btn btn-small", "Guardar límites"); eSave.type = "button";
          var eMsg = el("p", "msg"); eMsg.hidden = true;
          append(editBox, field("Vencimiento (vacío = no vence)", eExp, "ce-exp-" + c.id), field("Máximo de usos (vacío = sin límite)", eMax, "ce-max-" + c.id), field("Compra mínima (vacío = sin mínimo)", eMin, "ce-min-" + c.id), eSave, eMsg);
          eSave.addEventListener("click", function () {
            var mx = eMax.value.trim(); var body = { expiresAt: eExp.value ? toIso(eExp.value) : null, maxUses: mx === "" ? null : Number(mx), minPurchase: eMin.value.trim() === "" ? null : eMin.value.trim().replace(",", ".") };
            if (!window.confirm("¿Guardar los nuevos límites del cupón " + c.code + "?\n\nSi dejás el vencimiento vacío, el cupón no vence.")) return;
            eSave.disabled = true;
            api("/admin/coupons/" + c.id + "/edit", { method: "POST", body: body }).then(function (r2) { eSave.disabled = false; if (G.handleExpired(r2)) return; if (!r2.ok) { failMsg(eMsg, r2, "No se pudo guardar."); return; } setMsg(msg, "Límites guardados.", "ok"); refresh(); }).catch(function () { eSave.disabled = false; net(eMsg); });
          });
          append(acts, tg, ed); append(card, acts, editBox); append(list, card);
        });
      }).catch(function () { if (my === req) { clear(list); append(list, el("p", "msg error", "No se pudo conectar con el servidor.")); } });
    }
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var maxS = iMax.value.trim(), body = { code: iCode.value.trim(), kind: sKind.value, value: iVal.value.trim().replace(",", "."), scope: sScope.value,
        expiresAt: iExp.value ? toIso(iExp.value) : null, maxUses: maxS === "" ? null : Number(maxS), minPurchase: iMin.value.trim() === "" ? null : iMin.value.trim().replace(",", ".") };
      if (sKind.value === "percent") body.value = Number(body.value);
      if (sScope.value === "products") body.productIds = Array.prototype.filter.call(prodSel.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
      if (!body.code) { setMsg(msg, "Escribí el código del cupón.", true); return; }
      if (!window.confirm("¿Crear el cupón " + body.code.toUpperCase() + " (" + (sKind.value === "percent" ? body.value + "%" : money(Number(body.value))) + ")?")) return;
      save.disabled = true;
      api("/admin/coupons", { method: "POST", body: body }).then(function (r) {
        save.disabled = false; if (G.handleExpired(r)) return;
        if (!r.ok) { failMsg(msg, r, "No se pudo crear el cupón."); return; }
        setMsg(msg, "Cupón creado.", "ok"); form.reset(); prodBox.hidden = true; refresh();
      }).catch(function () { save.disabled = false; net(msg); });
    });
    refresh();
  }

  // =====================================================================
  // AVISOS (notificaciones)
  // =====================================================================
  var bell = null;
  function setBell(n) { if (!bell) bell = document.querySelector('[data-nav="avisos"]'); if (!bell) return; bell.textContent = n > 0 ? "Avisos (" + (n > 99 ? "99+" : n) + ")" : "Avisos"; bell.classList.toggle("has-unread", n > 0); }
  function pollBell() {
    if ($("view-panel").hidden) return;
    api("/admin/notifications?unread=1").then(function (r) { if (r.ok) setBell(r.data.unread); }).catch(function () { /* silencioso */ });
  }
  function startPolling() { if (pollTimer) return; pollBell(); pollTimer = setInterval(function () { if ($("view-panel").hidden) { clearInterval(pollTimer); pollTimer = null; setBell(0); return; } pollBell(); }, 60000); }
  var NOTIF_ICON = { new_order: "Pedido nuevo", transfer_pending: "Transferencia", payment_confirmed: "Pago", ready_to_prepare: "Preparar", stock_low: "Poco stock", stock_out: "Sin stock" };
  var NOTIF_KIND = { new_order: "info", transfer_pending: "warn", payment_confirmed: "ok", ready_to_prepare: "info", stock_low: "warn", stock_out: "bad" };
  function viewNotifs() {
    var head = pageHead("Avisos", "Se generan solos a partir de los pedidos y el stock reales. Se actualizan cada minuto mientras tenés el panel abierto.");
    var acts = el("div", "row"); var all = el("button", "btn btn-small btn-ghost", "Marcar todo como leído"); all.type = "button"; all.id = "nt-all";
    var onlyUnread = el("label", "inline-check"); var cb = el("input"); cb.type = "checkbox"; cb.id = "nt-unread"; cb.style.cssText = "width:auto;margin-right:6px"; append(onlyUnread, cb, document.createTextNode("Solo no leídos"));
    append(acts, all, onlyUnread); append(head, acts); var msg = el("p", "msg"); msg.hidden = true; append(head, msg); append(box, head);
    var list = el("div", "card"); list.id = "nt-list"; append(box, list);
    var my = req;
    function load() {
      api("/admin/notifications" + (cb.checked ? "?unread=1" : "")).then(function (r) {
        if (my !== req) return; if (G.handleExpired(r)) return; clear(list);
        if (!r.ok) { append(list, el("p", "msg error", (r.data && r.data.error) || "No se pudieron cargar los avisos.")); return; }
        setBell(r.data.unread);
        if (!r.data.notifications.length) { append(list, el("p", "muted", "No hay avisos.")); return; }
        r.data.notifications.forEach(function (n) {
          var row = el("div", "notif" + (n.read ? "" : " unread"));
          var top = el("div", "sub-top"); append(top, badge(NOTIF_ICON[n.type] || n.type, NOTIF_KIND[n.type]), el("strong", "", n.title)); append(row, top);
          if (n.body) { var b = el("p", "muted", n.body); b.style.margin = "2px 0"; row.appendChild(b); }
          var foot = el("div", "row"); append(foot, el("span", "muted", when(n.createdAt) + " "));
          var target = n.link === "orders" ? "#pedidos" : /^products:[a-z0-9-]+$/.test(n.link || "") ? "#producto/" + n.link.slice(9) : null;
          if (target) { var a = el("a", "link-strong", n.link === "orders" ? "Ver pedidos →" : "Ver producto →"); a.href = target; foot.appendChild(a); }
          if (!n.read) { var rb = el("button", "btn btn-small btn-ghost", "Marcar leído"); rb.type = "button"; rb.addEventListener("click", function () { api("/admin/notifications/read", { method: "POST", body: { ids: [n.id] } }).then(function () { load(); }); }); foot.appendChild(rb); }
          append(row, foot); append(list, row);
        });
      }).catch(function () { if (my === req) { clear(list); append(list, el("p", "msg error", "No se pudo conectar con el servidor.")); } });
    }
    all.addEventListener("click", function () { api("/admin/notifications/read", { method: "POST", body: { all: true } }).then(function (r) { if (G.handleExpired(r)) return; load(); }).catch(function () { net(msg); }); });
    cb.addEventListener("change", load);
    load();
  }

  // =====================================================================
  // CARRITOS ABANDONADOS
  // =====================================================================
  function waLink(phone, name, items) {
    var d = String(phone || "").replace(/\D/g, "").replace(/^0+/, "");
    if (d.length < 8) return null;
    if (d.indexOf("54") !== 0) d = "549" + d; // Argentina (celular); revisá el número si no abre el chat
    var msg = "Hola" + (name ? " " + name : "") + "! Te escribimos de GRIP SPORTS. Vimos que dejaste en tu carrito: " + items.map(function (i) { return i.name; }).join(", ") + ". ¿Te ayudamos a terminar tu compra?";
    return "https://wa.me/" + d + "?text=" + encodeURIComponent(msg);
  }
  function viewCarts() {
    var head = pageHead("Carritos abandonados", "Clientes que armaron un carrito y no compraron en la última hora. No se reserva ni se descuenta stock. Solo ves los datos de contacto de quienes tildaron la autorización; no se envía ningún mensaje automático: el botón abre WhatsApp o tu correo para que escribas vos. Los carritos se borran a los 45 días.");
    var msg = el("p", "msg"); msg.hidden = true; append(head, msg); append(box, head);
    var list = el("div", "card"); list.id = "ct-list"; append(box, list);
    var my = req;
    function load() {
      api("/admin/carts").then(function (r) {
        if (my !== req) return; if (G.handleExpired(r)) return; clear(list);
        if (!r.ok) { append(list, el("p", "msg error", (r.data && r.data.error) || "No se pudieron cargar los carritos.")); return; }
        append(list, el("h2", "", r.data.carts.length + " carrito(s)"));
        if (!r.data.carts.length) { append(list, el("p", "muted", "No hay carritos para recuperar por ahora.")); return; }
        r.data.carts.forEach(function (c) {
          var card = el("div", "sub-card");
          var top = el("div", "sub-top"); append(top, el("strong", "", money(c.subtotal)), el("span", "muted", "Última actividad: " + when(c.updatedAt)), c.consent ? badge("Autorizó contacto", "ok") : badge("Sin datos de contacto", ""), c.contactedAt ? badge("Contactado " + when(c.contactedAt), "info") : null); card.appendChild(top);
          var ul = el("ul", "plain"); c.items.forEach(function (i) { ul.appendChild(el("li", "", i.qty + " × " + i.name + (i.color ? " · " + i.color : "") + (i.size ? " · talle " + i.size : "") + " — " + money(i.unitPrice))); }); card.appendChild(ul);
          var acts = el("div", "row");
          if (c.contact) {
            var who = el("p", "muted", [c.contact.name, c.contact.email, c.contact.phone].filter(Boolean).join(" · ")); card.insertBefore(who, acts);
            var wl = waLink(c.contact.phone, c.contact.name, c.items);
            if (wl) { var a = el("a", "btn btn-small", "Escribir por WhatsApp"); a.href = wl; a.target = "_blank"; a.rel = "noopener noreferrer"; acts.appendChild(a); }
            if (c.contact.email) { var m = el("a", "btn btn-small btn-ghost", "Enviar email"); m.href = "mailto:" + encodeURIComponent(c.contact.email).replace(/%40/g, "@") + "?subject=" + encodeURIComponent("Tu carrito en GRIP SPORTS") + "&body=" + encodeURIComponent("Hola" + (c.contact.name ? " " + c.contact.name : "") + "! Vimos que dejaste en tu carrito: " + c.items.map(function (i) { return i.name; }).join(", ") + ". Si necesitás ayuda para terminar tu compra, respondé este mensaje. ¡Gracias!"); acts.appendChild(m); }
          }
          var done = el("button", "btn btn-small btn-ghost", "Marcar contactado"); done.type = "button";
          done.addEventListener("click", function () { api("/admin/carts/" + c.id + "/contacted", { method: "POST", body: {} }).then(function (r2) { if (G.handleExpired(r2)) return; load(); }); });
          var del = el("button", "btn btn-small btn-ghost", "Borrar"); del.type = "button";
          del.addEventListener("click", function () { if (!window.confirm("¿Borrar este carrito y sus datos de contacto?")) return; api("/admin/carts/" + c.id + "/delete", { method: "POST", body: {} }).then(function (r2) { if (G.handleExpired(r2)) return; load(); }); });
          append(acts, done, del); card.appendChild(acts); list.appendChild(card);
        });
      }).catch(function () { if (my === req) { clear(list); append(list, el("p", "msg error", "No se pudo conectar con el servidor.")); } });
    }
    load();
  }
})();
