/* Panel de administración GRIP SPORTS — Etapa 3 (productos, datos, precios, stock y activación).
   Usa solo las funciones que expone admin.js (window.GSAdmin); no tiene acceso al token.
   Todo el contenido dinámico se inserta con textContent (nunca innerHTML).
   Las reglas (rangos, precio tachado > precio, stock desactualizado) las decide el servidor. */
(function () {
  "use strict";
  var G = window.GSAdmin;
  if (!G) return;
  var $ = G.$, el = G.el, append = G.append, clear = G.clear, setMsg = G.setMsg, badge = G.badge, api = G.api;

  var MODE_LABELS = {
    "color-size-pending": "Stock por color (el talle todavía no se controla)",
    "color-only": "Stock por color",
    "color-qty": "Stock por color",
    "simple-qty": "Producto único con cantidad",
    "simple-status": "Producto único (la tienda muestra solo Disponible / Sin stock)"
  };
  var FIELD_LABELS = { precio: "Precio", precio_tachado: "Precio tachado", stock: "Stock", activo: "Estado", nombre: "Nombre", descripcion: "Descripción", marca: "Marca", categoria: "Categoría", creado: "Producto creado", eliminado: "Producto eliminado", stock_talle: "Stock por talle", talles: "Talles", talle: "Talle único", variante: "Color", color_nombre: "Nombre del color", color_hex: "Tono del color", foto: "Foto", foto_principal: "Foto principal", foto_orden: "Orden de fotos", foto_color: "Color de la foto" };
  var LOW_STOCK = 2;

  var products = [];
  var listReq = 0, prodReq = 0;
  var currentId = null;
  var categories = [];

  function money(n) { return G.fmtMoney(n); }
  function promoPct(p) {
    if (p.comparePrice === null || p.comparePrice <= p.price) return null;
    return Math.round((1 - p.price / p.comparePrice) * 100);
  }
  function stockBadge(p) {
    if (p.stockTotal <= 0) return badge("Sin stock", "bad");
    if (p.stockTotal <= LOW_STOCK) return badge(p.stockTotal + " · Últimas", "warn");
    return badge(String(p.stockTotal), "ok");
  }
  function valueText(field, v) {
    if (v === null || v === undefined) return "—";
    if (field === "precio" || field === "precio_tachado") return money(Number(v));
    if (v === "") return "(vacío)";
    if (field === "descripcion" && String(v).length > 70) return "“" + String(v).slice(0, 70) + "…”";
    if (field === "nombre" || field === "marca" || field === "descripcion") return "“" + v + "”";
    return String(v);
  }

  // ---------- historial (compartido por listado y detalle) ----------
  function renderHistory(ul, events, withProduct) {
    clear(ul);
    if (!events.length) { ul.appendChild(el("li", "", "Todavía no hay cambios registrados.")); return; }
    events.forEach(function (e) {
      var li = el("li");
      var what = FIELD_LABELS[e.field] || e.field;
      if (e.color) what += " (" + e.color + ")";
      if (withProduct) what = (e.productName || e.productId) + " — " + what;
      append(li, el("span", "when", G.fmtDateSec(e.at) + " · " + (e.actor || "—")),
        el("span", "", what + ": " + valueText(e.field, e.from) + " → " + valueText(e.field, e.to)));
      ul.appendChild(li);
    });
  }

  // ---------- listado ----------
  function matches(p, q, state) {
    if (q) {
      var hay = (p.name + " " + (p.brand || "") + " " + p.category).toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    if (state === "promo") return promoPct(p) !== null;
    if (state === "out") return p.stockTotal <= 0;
    if (state === "low") return p.stockTotal > 0 && p.stockTotal <= LOW_STOCK;
    if (state === "inactive") return !p.active;
    if (state === "active") return p.active;
    return true;
  }

  function renderList() {
    var q = $("p-q").value.trim().toLowerCase();
    var state = $("p-state").value;
    var rows = products.filter(function (p) { return matches(p, q, state); });
    var body = $("products-body");
    clear(body);
    $("products-count").textContent = rows.length + " de " + products.length + " productos";
    if (!rows.length) {
      var tr0 = el("tr"); var td0 = el("td", "empty", "No hay productos con ese filtro."); td0.colSpan = 6;
      tr0.appendChild(td0); body.appendChild(tr0); return;
    }
    function cell(label, content, cls) {
      var td = el("td", cls || "");
      td.setAttribute("data-label", label);
      if (typeof content === "string") td.textContent = content; else td.appendChild(content);
      return td;
    }
    rows.forEach(function (p) {
      var tr = el("tr");
      var name = el("span", "");
      name.appendChild(el("span", "code", p.name));
      name.appendChild(el("span", "sub", (p.brand ? p.brand + " · " : "") + p.category));
      var pct = promoPct(p);
      var promo = pct === null ? "—" : (function () {
        var s = el("span", ""); s.appendChild(badge("−" + pct + "%", "info"));
        s.appendChild(el("span", "sub", "Tachado " + money(p.comparePrice))); return s;
      })();
      tr.appendChild(cell("Producto", name));
      tr.appendChild(cell("Precio", money(p.price)));
      tr.appendChild(cell("Promo", promo));
      tr.appendChild(cell("Stock", stockBadge(p)));
      tr.appendChild(cell("Estado", p.active ? badge("Activo", "ok") : badge("Inactivo · oculto", "warn")));
      var a = el("a", "btn btn-small btn-ghost", "Editar");
      a.href = "#producto/" + encodeURIComponent(p.id);
      tr.appendChild(cell("", a, "cell-action"));
      body.appendChild(tr);
    });
  }

  function showList() {
    closeCreate();
    var my = ++listReq;
    setMsg($("products-msg"), "");
    $("products-count").textContent = "Cargando… (si el servidor estaba inactivo, puede tardar hasta un minuto)";
    api("/admin/products").then(function (r) {
      if (my !== listReq) return;
      if (G.handleExpired(r)) return;
      if (!r.ok) { $("products-count").textContent = ""; setMsg($("products-msg"), r.data.error || "No se pudo cargar el listado.", true); return; }
      products = r.data.products || [];
      categories = r.data.categories || [];
      renderList();
    }).catch(function () {
      if (my !== listReq) return;
      $("products-count").textContent = "";
      setMsg($("products-msg"), "No se pudo conectar con el servidor. Probá de nuevo.", true);
    });
    api("/admin/catalog/history").then(function (r) {
      if (my !== listReq || !r.ok) return;
      renderHistory($("catalog-history"), r.data.events || [], true);
    }).catch(function () {});
  }

  // ---------- detalle / edición ----------
  function field(labelText, input, id) {
    var wrap = el("div", "form-row");
    var l = el("label", "", labelText); l.setAttribute("for", id);
    input.id = id;
    append(wrap, l, input);
    return wrap;
  }
  function textInput(value, ph) {
    var i = el("input"); i.type = "text"; i.inputMode = "decimal"; i.maxLength = 12; i.autocomplete = "off";
    i.value = value === null || value === undefined ? "" : String(value);
    if (ph) i.placeholder = ph;
    return i;
  }

  function detailsCard(p) {
    var card = el("div", "card");
    append(card, el("h2", "", "Datos del producto"));
    append(card, el("p", "muted", "Nombre, marca, categoría y descripción tal como se ven en la tienda. La categoría se elige entre las existentes. No se pueden usar los símbolos < > ni comillas dobles en nombre y marca."));
    var form = el("form"); form.noValidate = true;
    var iName = el("input"); iName.type = "text"; iName.maxLength = 100; iName.value = p.name; iName.autocomplete = "off";
    var iBrand = el("input"); iBrand.type = "text"; iBrand.maxLength = 60; iBrand.value = p.brand || ""; iBrand.autocomplete = "off";
    var sel = el("select");
    (p.categories || []).forEach(function (c) { var o = el("option", "", c.name); o.value = String(c.id); if (c.id === p.categoryId) o.selected = true; sel.appendChild(o); });
    var iDesc = el("textarea"); iDesc.maxLength = 500; iDesc.value = p.description || "";
    var counter = el("p", "hint");
    function upd() { counter.textContent = iDesc.value.length + " / 500 caracteres"; }
    iDesc.addEventListener("input", upd); upd();
    append(form, field("Nombre", iName, "d-name"), field("Marca (opcional)", iBrand, "d-brand"), field("Categoría", sel, "d-cat"), field("Descripción", iDesc, "d-desc"), counter);
    var msg = el("p", "msg", ""); msg.hidden = true; msg.setAttribute("role", "alert");
    var save = el("button", "btn", "Guardar datos"); save.type = "submit";
    append(form, save, msg);
    function squash(t) { return String(t).replace(/\s+/g, " ").trim(); }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var body = { from: { name: p.name, brand: p.brand || "", description: p.description || "", categoryId: p.categoryId } };
      var lines = [];
      var nName = squash(iName.value), nBrand = squash(iBrand.value), nDesc = squash(iDesc.value), nCat = Number(sel.value);
      if (nName !== p.name) { body.name = nName; lines.push("Nombre: “" + p.name + "” → “" + nName + "”"); }
      if (nBrand !== (p.brand || "")) { body.brand = nBrand; lines.push("Marca: “" + (p.brand || "") + "” → “" + nBrand + "”"); }
      if (nCat !== p.categoryId) {
        var oldC = (p.categories || []).filter(function (c) { return c.id === p.categoryId; })[0];
        body.categoryId = nCat; lines.push("Categoría: " + (oldC ? oldC.name : "?") + " → " + sel.options[sel.selectedIndex].text);
      }
      if (nDesc !== squash(p.description || "")) { body.description = nDesc; lines.push("Descripción: se modifica el texto"); }
      if (!lines.length) { setMsg(msg, "No hay cambios para guardar.", true); return; }
      if (!window.confirm("¿Guardar estos cambios en “" + p.name + "”?\n\n" + lines.join("\n") + "\n\nSe ven en la tienda al recargarla.")) return;
      save.disabled = true; setMsg(msg, "");
      api("/admin/products/" + encodeURIComponent(p.id) + "/details", { method: "POST", body: body }).then(function (r) {
        if (G.handleExpired(r)) return;
        if (r.ok) { renderProduct(r.data.product); setMsg($("product-msg"), r.data.changed.length ? "Datos guardados y registrados." : "No había cambios para guardar.", "ok"); }
        else {
          save.disabled = false;
          setMsg(msg, r.data.error || "No se pudo guardar.", true);
          if (r.status === 409) setTimeout(function () { loadProduct(p.id, r.data.error); }, 0);
        }
      }).catch(function () { save.disabled = false; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    });
    card.appendChild(form);
    return card;
  }

  function visibilityCard(p) {
    var card = el("div", "card");
    append(card, el("h2", "", "Visibilidad en la tienda"));
    var state = el("p", "");
    state.appendChild(badge(p.active ? "Activo: se muestra y se puede comprar" : "Inactivo: oculto y no se puede comprar", p.active ? "ok" : "warn"));
    card.appendChild(state);
    append(card, el("p", "muted", p.active
      ? "Si lo desactivás, deja de verse en la tienda y no se puede comprar. No se borra nada: el producto, su stock, sus precios, su historial y los pedidos ya hechos quedan como están. Podés volver a activarlo cuando quieras."
      : "Mientras esté inactivo no aparece en la tienda y nadie puede comprarlo. Al activarlo vuelve a mostrarse con su precio y stock actuales."));
    var msg = el("p", "msg", ""); msg.hidden = true; msg.setAttribute("role", "alert");
    var btn = el("button", p.active ? "btn btn-ghost" : "btn", p.active ? "Desactivar producto" : "Activar producto"); btn.type = "button";
    btn.addEventListener("click", function () {
      var target = !p.active;
      var q = target
        ? "¿Activar “" + p.name + "”?\n\nVuelve a mostrarse en la tienda y se puede comprar."
        : "¿Desactivar “" + p.name + "”?\n\nDeja de mostrarse en la tienda y no se podrá comprar. No se borra nada y los pedidos ya hechos no cambian.";
      if (!window.confirm(q)) return;
      btn.disabled = true; setMsg(msg, "");
      api("/admin/products/" + encodeURIComponent(p.id) + "/active", { method: "POST", body: { active: target, from: p.active } }).then(function (r) {
        if (G.handleExpired(r)) return;
        if (r.ok) { renderProduct(r.data.product); setMsg($("product-msg"), r.data.changed ? (target ? "Producto activado." : "Producto desactivado.") : "No había cambios para guardar.", "ok"); }
        else {
          btn.disabled = false;
          setMsg(msg, r.data.error || "No se pudo guardar.", true);
          if (r.status === 409 && /cambió/.test(r.data.error || "")) setTimeout(function () { loadProduct(p.id, r.data.error); }, 0);
        }
      }).catch(function () { btn.disabled = false; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    });
    append(card, btn, msg);
    return card;
  }

  function priceCard(p) {
    var card = el("div", "card");
    append(card, el("h2", "", "Precio y promo"));
    append(card, el("p", "muted", "El precio de venta es el que se cobra. El precio tachado (opcional) es el valor “antes”: si lo cargás, la tienda muestra “Promo vigente”. El 10% por transferencia no se administra acá."));
    var form = el("form"); form.noValidate = true;
    var iPrice = textInput(p.price), iCompare = textInput(p.comparePrice, "Sin promo");
    append(form, field("Precio de venta (ARS)", iPrice, "e-price"), field("Precio tachado (ARS, opcional)", iCompare, "e-compare"));
    var preview = el("p", "hint");
    function upd() {
      var pr = Number(String(iPrice.value).replace(",", ".")), cp = String(iCompare.value).trim() === "" ? null : Number(String(iCompare.value).replace(",", "."));
      if (cp !== null && pr > 0 && cp > pr) preview.textContent = "Promo: −" + Math.round((1 - pr / cp) * 100) + "% (se mostrará el precio tachado " + money(cp) + ").";
      else if (cp !== null) preview.textContent = "El precio tachado tiene que ser mayor que el precio de venta.";
      else preview.textContent = "Sin promo vigente.";
    }
    iPrice.addEventListener("input", upd); iCompare.addEventListener("input", upd); upd();
    var msg = el("p", "msg", ""); msg.hidden = true; msg.setAttribute("role", "alert");
    var save = el("button", "btn", "Guardar precios"); save.type = "submit";
    var noPromo = el("button", "btn btn-ghost", "Quitar promo"); noPromo.type = "button";
    noPromo.disabled = p.comparePrice === null;
    append(form, preview, save, document.createTextNode(" "), noPromo, msg);

    function send(body, confirmText) {
      if (!window.confirm(confirmText)) return;
      save.disabled = true; noPromo.disabled = true; setMsg(msg, "");
      body.from = { price: p.price, comparePrice: p.comparePrice };
      api("/admin/products/" + encodeURIComponent(p.id) + "/price", { method: "POST", body: body }).then(function (r) {
        if (G.handleExpired(r)) return;
        if (r.ok) {
          renderProduct(r.data.product);
          setMsg($("product-msg"), r.data.changed.length ? "Cambios guardados y registrados." : "No había cambios para guardar.", "ok");
        } else {
          save.disabled = false; noPromo.disabled = p.comparePrice === null;
          setMsg(msg, r.data.error || "No se pudo guardar.", true);
          if (r.status === 409) setTimeout(function () { loadProduct(p.id, r.data.error); }, 0);
        }
      }).catch(function () { save.disabled = false; noPromo.disabled = p.comparePrice === null; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      send({ price: iPrice.value.trim(), comparePrice: iCompare.value.trim() === "" ? null : iCompare.value.trim() },
        "¿Guardar estos precios para “" + p.name + "”?\n\nPrecio: " + money(p.price) + " → " + iPrice.value.trim() +
        "\nPrecio tachado: " + (p.comparePrice === null ? "sin promo" : money(p.comparePrice)) + " → " + (iCompare.value.trim() || "sin promo") +
        "\n\nEl cambio se ve en la tienda al recargarla.");
    });
    noPromo.addEventListener("click", function () {
      send({ comparePrice: null }, "¿Quitar la promo vigente de “" + p.name + "”? El precio de venta no cambia.");
    });
    card.appendChild(form);
    return card;
  }

  function stockCard(p) {
    var card = el("div", "card");
    append(card, el("h2", "", "Stock"));
    append(card, el("p", "muted", (MODE_LABELS[p.mode] || "") + ". El stock baja solo cuando se hace una compra. Si cargás un número, reemplaza al actual."));
    var msg = el("p", "msg", ""); msg.hidden = true; msg.setAttribute("role", "alert");
    var wrap = el("div", "table-wrap"), table = el("table", "items-table"), head = el("thead"), hr = el("tr");
    ["Variante", "Stock actual", "Nuevo stock", ""].forEach(function (t) { hr.appendChild(el("th", "", t)); });
    head.appendChild(hr); table.appendChild(head);
    var tb = el("tbody");
    p.variants.forEach(function (v) {
      var tr = el("tr");
      function td(label, content) { var c = el("td"); c.setAttribute("data-label", label); if (typeof content === "string") c.textContent = content; else c.appendChild(content); tr.appendChild(c); return c; }
      var label = v.color || "Único";
      td("Variante", label);
      td("Stock actual", String(v.stock) + (v.sizeStock ? " (por talle)" : ""));
      if (v.sizeStock) {
        td("Nuevo stock", "Se edita en “Stock por talle”");
        td("", "").className = "cell-action";
        tb.appendChild(tr);
        return;
      }
      var inp = el("input"); inp.type = "number"; inp.min = "0"; inp.max = "100000"; inp.step = "1"; inp.value = String(v.stock);
      inp.setAttribute("aria-label", "Nuevo stock de " + label);
      td("Nuevo stock", inp);
      var actions = el("span", "");
      var save = el("button", "btn btn-small", "Guardar"); save.type = "button";
      var zero = el("button", "btn btn-small btn-ghost", "Marcar agotado"); zero.type = "button";
      zero.disabled = v.stock === 0;
      actions.appendChild(save); actions.appendChild(document.createTextNode(" ")); actions.appendChild(zero);
      td("", actions).className = "cell-action";
      function send(to) {
        if (!/^\d+$/.test(String(to).trim())) { setMsg(msg, "Ingresá un número entero (0 o más).", true); return; }
        to = Number(to);
        if (to === v.stock) { setMsg(msg, "El stock ya es " + v.stock + ".", true); return; }
        if (!window.confirm("¿Cambiar el stock de “" + p.name + "” (" + label + ") de " + v.stock + " a " + to + "?")) return;
        save.disabled = true; zero.disabled = true; setMsg(msg, "");
        api("/admin/products/" + encodeURIComponent(p.id) + "/stock", { method: "POST", body: { variantId: v.id, from: v.stock, to: to } }).then(function (r) {
          if (G.handleExpired(r)) return;
          if (r.ok) { renderProduct(r.data.product); setMsg($("product-msg"), "Stock guardado y registrado.", "ok"); }
          else {
            save.disabled = false; zero.disabled = v.stock === 0;
            setMsg(msg, r.data.error || "No se pudo guardar.", true);
            if (r.status === 409) setTimeout(function () { loadProduct(p.id, r.data.error); }, 0);
          }
        }).catch(function () { save.disabled = false; zero.disabled = v.stock === 0; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
      }
      save.addEventListener("click", function () { send(inp.value); });
      zero.addEventListener("click", function () { send("0"); });
      tb.appendChild(tr);
    });
    table.appendChild(tb); wrap.appendChild(table);
    append(card, wrap, msg);
    return card;
  }

  function renderProduct(p) {
    currentId = p.id;
    var root = $("product-detail");
    clear(root);
    var head = el("div", "card");
    var top = el("div", "detail-head");
    append(top, el("h1", "", p.name));
    var bs = el("div", "badges");
    bs.appendChild(badge(p.active ? "Activo" : "Inactivo", p.active ? "ok" : "warn"));
    bs.appendChild(stockBadge(p));
    top.appendChild(bs);
    head.appendChild(top);
    var kv = el("dl", "kv");
    [["Categoría", p.category], ["Marca", p.brand || "—"], ["Código", p.id]].forEach(function (r) {
      append(kv, el("dt", "", r[0]), el("dd", "", r[1]));
    });
    head.appendChild(kv);
    root.appendChild(head);
    root.appendChild(detailsCard(p));
    root.appendChild(visibilityCard(p));
    root.appendChild(priceCard(p));
    root.appendChild(stockCard(p));
    if (window.GSCatalogExtra) {
      window.GSCatalogExtra.cards(p, {
        render: function (prod, okText) { renderProduct(prod); if (okText) setMsg($("product-msg"), okText, "ok"); },
        reload: function (id, notice) { loadProduct(id, notice); },
        deleted: function (prod) {
          location.hash = "#productos";
          setTimeout(function () { setMsg($("products-msg"), "Producto “" + prod.name + "” eliminado y registrado en el historial.", "ok"); }, 0);
        }
      }).forEach(function (c) { root.appendChild(c); });
    }
    var hist = el("div", "card");
    hist.appendChild(el("h2", "", "Historial de cambios"));
    var ul = el("ul", "history");
    renderHistory(ul, p.history || [], false);
    hist.appendChild(ul);
    root.appendChild(hist);
  }

  function loadProduct(id, notice) {
    var my = ++prodReq;
    setMsg($("product-msg"), notice || "", notice ? true : "");
    if (!notice) clear($("product-detail"));
    api("/admin/products/" + encodeURIComponent(id)).then(function (r) {
      if (my !== prodReq) return;
      if (G.handleExpired(r)) return;
      if (!r.ok) { setMsg($("product-msg"), r.data.error || "No se pudo cargar el producto.", true); return; }
      renderProduct(r.data.product);
    }).catch(function () {
      if (my !== prodReq) return;
      setMsg($("product-msg"), "No se pudo conectar con el servidor. Probá de nuevo.", true);
    });
  }

  // ---------- alta de producto (paso 5) ----------
  var MODE_CHOICES = [
    ["color-only", "Por color (sin talle)"],
    ["color-size-pending", "Por color, con talles informativos"],
    ["color-qty", "Por color, con talle único"],
    ["simple-qty", "Producto único con cantidad"],
    ["simple-status", "Producto único (la tienda muestra Disponible / Sin stock)"]
  ];
  var MODE_HELP = {
    "color-only": "Cada color tiene su propio stock. La tienda no muestra talle.",
    "color-size-pending": "Cada color tiene su stock. Los talles se muestran en la tienda pero NO se controla stock por talle.",
    "color-qty": "Cada color tiene su stock y la tienda muestra un talle único (por ejemplo “Talle único”).",
    "simple-qty": "Un solo stock para todo el producto.",
    "simple-status": "Cargás la cantidad real de unidades. La tienda muestra solo Disponible (más de 0) o Sin stock (0), y se puede comprar hasta 5 por pedido."
  };
  function closeCreate() {
    var box = $("create-box");
    if (!box) return;
    clear(box); box.hidden = true;
    var b = $("p-new"); if (b) b.hidden = false;
  }
  function openCreate() {
    var box = $("create-box");
    clear(box); box.hidden = false; $("p-new").hidden = true;
    var card = el("div", "card");
    append(card, el("h2", "", "Crear producto"));
    append(card, el("p", "muted", "El producto se crea sin fotos (la tienda muestra “Foto próximamente”). Nombre y marca no admiten los símbolos < > ni comillas dobles. Por seguridad queda INACTIVO salvo que lo actives acá."));
    var form = el("form"); form.noValidate = true;
    var iName = el("input"); iName.type = "text"; iName.maxLength = 100; iName.autocomplete = "off";
    var iBrand = el("input"); iBrand.type = "text"; iBrand.maxLength = 60; iBrand.autocomplete = "off";
    var sCat = el("select");
    var o0 = el("option", "", "Elegí una categoría…"); o0.value = ""; sCat.appendChild(o0);
    categories.forEach(function (c) { var o = el("option", "", c.name); o.value = String(c.id); sCat.appendChild(o); });
    var iDesc = el("textarea"); iDesc.maxLength = 500;
    var iPrice = textInput("", "Ej: 22500");
    var iCmp = textInput("", "Opcional");
    var sMode = el("select");
    var m0 = el("option", "", "Elegí el tipo…"); m0.value = ""; sMode.appendChild(m0);
    MODE_CHOICES.forEach(function (m) { var o = el("option", "", m[1]); o.value = m[0]; sMode.appendChild(o); });
    var modeHelp = el("p", "hint", "");
    var sActive = el("select");
    [["false", "Inactivo (oculto en la tienda)"], ["true", "Activo (visible y comprable)"]].forEach(function (a) { var o = el("option", "", a[1]); o.value = a[0]; sActive.appendChild(o); });
    // Nueva categoría (solo crear): se guarda en la base y aparece en este selector y en el de edición.
    var catBox = el("div", "");
    var btnNewCat = el("button", "btn btn-small btn-ghost", "+ Nueva categoría"); btnNewCat.type = "button"; btnNewCat.id = "n-cat-new";
    var newCatWrap = el("div", ""); newCatWrap.hidden = true; newCatWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px";
    var iNewCat = el("input"); iNewCat.type = "text"; iNewCat.maxLength = 40; iNewCat.autocomplete = "off"; iNewCat.id = "n-cat-name";
    iNewCat.placeholder = "Nombre de la categoría"; iNewCat.setAttribute("aria-label", "Nombre de la nueva categoría"); iNewCat.style.cssText = "flex:2 1 200px;min-width:0";
    var btnSaveCat = el("button", "btn btn-small", "Crear categoría"); btnSaveCat.type = "button"; btnSaveCat.id = "n-cat-save";
    var btnCancelCat = el("button", "btn btn-small btn-ghost", "Cancelar"); btnCancelCat.type = "button";
    var catMsg = el("p", "hint"); catMsg.id = "n-cat-msg";
    append(newCatWrap, iNewCat, btnSaveCat, btnCancelCat);
    append(catBox, sCat, btnNewCat, newCatWrap, catMsg);
    var catRow = el("div", "form-row"); var catLbl = el("label", "", "Categoría"); catLbl.setAttribute("for", "n-cat"); sCat.id = "n-cat"; append(catRow, catLbl, catBox);
    catMsg.hidden = true;
    btnNewCat.addEventListener("click", function () { newCatWrap.hidden = false; btnNewCat.hidden = true; iNewCat.focus(); });
    btnCancelCat.addEventListener("click", function () { newCatWrap.hidden = true; btnNewCat.hidden = false; iNewCat.value = ""; setMsg(catMsg, "", false); });
    btnSaveCat.addEventListener("click", function () {
      var nm = iNewCat.value.replace(/\s+/g, " ").trim();
      if (nm.length < 2) { setMsg(catMsg, "Escribí el nombre de la categoría (mínimo 2 caracteres).", true); return; }
      if (!window.confirm("¿Crear la categoría “" + nm + "”?\n\nQueda disponible al crear y editar productos. Los productos existentes no se modifican.")) return;
      btnSaveCat.disabled = true; setMsg(catMsg, "Creando…", "ok");
      api("/admin/categories", { method: "POST", body: { name: nm } }).then(function (r) {
        btnSaveCat.disabled = false;
        if (G.handleExpired(r)) return;
        if (!r.ok) { setMsg(catMsg, r.data.error || "No se pudo crear la categoría.", true); return; }
        categories = r.data.categories || categories;
        clear(sCat);
        var z = el("option", "", "Elegí una categoría…"); z.value = ""; sCat.appendChild(z);
        categories.forEach(function (c) { var o = el("option", "", c.name); o.value = String(c.id); if (c.id === r.data.category.id) o.selected = true; sCat.appendChild(o); });
        iNewCat.value = ""; newCatWrap.hidden = true; btnNewCat.hidden = false;
        setMsg(catMsg, "Categoría “" + r.data.category.name + "” creada y seleccionada.", "ok");
      }).catch(function () { btnSaveCat.disabled = false; setMsg(catMsg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    });
    append(form, field("Nombre", iName, "n-name"), field("Marca (opcional)", iBrand, "n-brand"), catRow,
      field("Descripción (opcional)", iDesc, "n-desc"), field("Precio de venta ($)", iPrice, "n-price"),
      field("Precio anterior tachado ($, opcional)", iCmp, "n-cmp"), field("Tipo de producto", sMode, "n-mode"), modeHelp);

    var variantBox = el("div", "");
    append(form, variantBox);
    append(form, field("Estado en la tienda", sActive, "n-active"));
    var colorRows = [];
    var iSizes = null, iTalle = null, iStock = null;
    function addColorRow() {
      var row = el("div", "form-row");
      var n = el("input"); n.type = "text"; n.maxLength = 30; n.placeholder = "Nombre del color"; n.autocomplete = "off"; n.setAttribute("aria-label", "Nombre del color");
      var h = el("input"); h.type = "color"; h.value = "#000000"; h.setAttribute("aria-label", "Color");
      var st = textInput("", "Stock"); st.setAttribute("aria-label", "Stock inicial");
      var rm = el("button", "btn btn-small btn-ghost", "Quitar"); rm.type = "button";
      var item = { n: n, h: h, st: st, row: row };
      rm.addEventListener("click", function () { colorRows = colorRows.filter(function (x) { return x !== item; }); row.remove(); });
      row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
      n.style.cssText = "flex:2 1 160px;min-width:0"; st.style.cssText = "flex:1 1 90px;min-width:0";
      h.style.cssText = "width:56px;height:42px;padding:2px;flex:0 0 auto";
      append(row, n, h, st, rm);
      colorRows.push(item); colorsWrap.appendChild(row);
    }
    var colorsWrap = el("div", "");
    function buildVariants() {
      clear(variantBox); colorRows = []; iSizes = iTalle = iStock = null;
      var mode = sMode.value;
      modeHelp.textContent = MODE_HELP[mode] || "";
      if (!mode) return;
      if (mode.indexOf("color") === 0) {
        append(variantBox, el("h3", "", "Colores y stock inicial"));
        colorsWrap = el("div", ""); variantBox.appendChild(colorsWrap);
        addColorRow();
        var add = el("button", "btn btn-small btn-ghost", "+ Agregar color"); add.type = "button";
        add.addEventListener("click", function () { if (colorRows.length < 12) addColorRow(); });
        variantBox.appendChild(add);
        if (mode === "color-size-pending") { iSizes = el("input"); iSizes.type = "text"; iSizes.maxLength = 80; iSizes.placeholder = "Ej: S, M, L, XL"; variantBox.appendChild(field("Talles (separados por coma)", iSizes, "n-sizes")); }
        if (mode === "color-qty") { iTalle = el("input"); iTalle.type = "text"; iTalle.maxLength = 30; iTalle.placeholder = "Ej: Talle único"; variantBox.appendChild(field("Talle único", iTalle, "n-talle")); }
      } else {
        iStock = textInput("", "Ej: 10"); variantBox.appendChild(field("Stock inicial (unidades reales)", iStock, "n-stock"));
      }
    }
    sMode.addEventListener("change", buildVariants);
    var msg = el("p", "msg", ""); msg.hidden = true; msg.setAttribute("role", "alert");
    var save = el("button", "btn", "Crear producto"); save.type = "submit";
    var cancel = el("button", "btn btn-ghost", "Cancelar"); cancel.type = "button"; cancel.style.marginLeft = "8px";
    cancel.addEventListener("click", closeCreate);
    append(form, save, cancel, msg);
    function squash(t) { return String(t).replace(/\s+/g, " ").trim(); }
    function stk(v) { var t = String(v).trim(); return /^\d{1,7}$/.test(t) ? Number(t) : t; }
    function num(v) { var t = String(v).trim().replace(/\./g, "").replace(",", "."); return t; }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var mode = sMode.value;
      var body = { name: squash(iName.value), brand: squash(iBrand.value), description: squash(iDesc.value),
        categoryId: sCat.value ? Number(sCat.value) : 0, mode: mode, price: num(iPrice.value), active: sActive.value === "true" };
      if (!body.name) { setMsg(msg, "Escribí el nombre.", true); return; }
      if (!sCat.value) { setMsg(msg, "Elegí una categoría.", true); return; }
      if (!mode) { setMsg(msg, "Elegí el tipo de producto.", true); return; }
      if (iCmp.value.trim() !== "") body.comparePrice = num(iCmp.value);
      var stockLines = [];
      if (mode.indexOf("color") === 0) {
        body.colors = colorRows.map(function (c) { return { name: squash(c.n.value), hex: c.h.value, stock: stk(c.st.value) }; });
        body.colors.forEach(function (c) { stockLines.push(c.name + ": " + c.stock); });
        if (mode === "color-size-pending") body.sizes = iSizes.value.split(",").map(squash).filter(Boolean);
        if (mode === "color-qty") body.talle = squash(iTalle.value);
      } else { body.stock = stk(iStock.value); stockLines.push("Stock: " + body.stock + (mode === "simple-status" ? (body.stock === 0 ? " (la tienda muestra Sin stock)" : " (la tienda muestra Disponible)") : "")); }
      var catName = sCat.options[sCat.selectedIndex].text;
      var txt = "¿Crear este producto?\n\n" + body.name + (body.brand ? " (" + body.brand + ")" : "") + "\nCategoría: " + catName +
        "\nPrecio: " + body.price + (body.comparePrice ? " (antes " + body.comparePrice + ")" : "") +
        "\nTipo: " + (MODE_CHOICES.filter(function (m) { return m[0] === mode; })[0][1]) +
        "\n" + stockLines.join("\n") + (body.sizes ? "\nTalles: " + body.sizes.join(", ") : "") + (body.talle ? "\nTalle: " + body.talle : "") +
        "\nEstado: " + (body.active ? "ACTIVO (se muestra y se puede comprar)" : "inactivo (oculto)") +
        "\n\nEl código del producto no se puede cambiar después.";
      if (!window.confirm(txt)) return;
      save.disabled = true; setMsg(msg, "");
      api("/admin/products", { method: "POST", body: body }).then(function (r) {
        if (G.handleExpired(r)) return;
        if (r.ok) { closeCreate(); location.hash = "#producto/" + encodeURIComponent(r.data.product.id); }
        else { save.disabled = false; setMsg(msg, r.data.error || "No se pudo crear el producto.", true); }
      }).catch(function () { save.disabled = false; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    });
    card.appendChild(form); box.appendChild(card);
    iName.focus();
  }
  $("p-new").addEventListener("click", openCreate);

  function reset() {
    closeCreate();
    listReq++; prodReq++; products = []; currentId = null;
    clear($("products-body")); clear($("product-detail")); clear($("catalog-history"));
    $("p-q").value = ""; $("p-state").value = "";
    setMsg($("products-msg"), ""); setMsg($("product-msg"), "");
  }

  $("products-filters").addEventListener("submit", function (e) { e.preventDefault(); });
  $("p-q").addEventListener("input", renderList);
  $("p-state").addEventListener("change", renderList);

  window.GSCatalog = Object.freeze({ showList: showList, showProduct: function (id) { loadProduct(id); }, reset: reset });
})();
