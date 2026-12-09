/* Panel de administración GRIP SPORTS — Etapa 3, paso 6 (fotos, stock por talle, colores y talles, eliminar).
   Se carga junto a catalog.js y le devuelve tarjetas para el detalle de un producto.
   Usa solo window.GSAdmin (no tiene acceso al token). Todo el contenido dinámico se inserta con
   textContent / propiedades del DOM (nunca innerHTML). Las reglas las decide el servidor. */
(function () {
  "use strict";
  var G = window.GSAdmin;
  if (!G) return;
  var el = G.el, append = G.append, clear = G.clear, setMsg = G.setMsg, api = G.api;

  var CLOUD_IMG_RE = /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/v\d+\/gripsports\/[a-z0-9-]+\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/;
  var MAX_RAW_BYTES = 25 * 1024 * 1024;
  var MAX_SIDE = 1600;

  function thumb(url, w) {
    if (!CLOUD_IMG_RE.test(url)) return "";
    return url.replace("/image/upload/", "/image/upload/c_fill,w_" + w + ",h_" + w + ",f_auto,q_auto/");
  }
  function msgEl() { var m = el("p", "msg", ""); m.hidden = true; m.setAttribute("role", "alert"); return m; }
  function btn(text, cls) { var b = el("button", "btn btn-small " + (cls || ""), text); b.type = "button"; return b; }
  function field(labelText, input, id) {
    var wrap = el("div", "form-row");
    var l = el("label", "", labelText); l.setAttribute("for", id);
    input.id = id;
    append(wrap, l, input);
    return wrap;
  }
  function numInput(value, label) {
    var i = el("input"); i.type = "number"; i.min = "0"; i.max = "100000"; i.step = "1"; i.inputMode = "numeric";
    i.value = value === null || value === undefined ? "" : String(value);
    if (label) i.setAttribute("aria-label", label);
    i.style.width = "84px";
    return i;
  }
  function intOrNull(v) { var t = String(v).trim(); return /^\d{1,7}$/.test(t) ? Number(t) : null; }
  function enc(s) { return encodeURIComponent(s); }

  /* Llamada común: POST, manejo de sesión vencida, éxito → vuelve a dibujar el producto. */
  function send(ctx, p, path, body, msg, okText, buttons, extraOk) {
    buttons.forEach(function (b) { b.disabled = true; });
    setMsg(msg, "");
    return api("/admin/products/" + enc(p.id) + path, { method: "POST", body: body || {} }).then(function (r) {
      if (G.handleExpired(r)) return null;
      if (r.ok) {
        if (extraOk) extraOk(r.data);
        if (r.data.product) ctx.render(r.data.product, okText);
        return r.data;
      }
      buttons.forEach(function (b) { b.disabled = false; });
      setMsg(msg, r.data.error || "No se pudo completar la operación.", true);
      if (r.status === 409) setTimeout(function () { ctx.reload(p.id, r.data.error); }, 0);
      return null;
    }).catch(function () {
      buttons.forEach(function (b) { b.disabled = false; });
      setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true);
      return null;
    });
  }

  // ======================= FOTOS =======================
  function photosCard(p, ctx) {
    var card = el("div", "card");
    card.id = "card-photos";
    append(card, el("h2", "", "Fotos"));
    var msg = msgEl();
    var imgs = p.images || [];
    append(card, el("p", "muted", "Hasta " + (p.maxImages || 10) + " fotos (JPG, PNG o WEBP). La primera es la principal: se ve en el listado y al abrir el producto. " +
      (imgs.length ? "La tienda muestra estas fotos." : "Mientras no cargues fotos acá, la tienda usa las que el producto ya tenía (si tenía).")));
    if (!p.photosConfigured) {
      append(card, el("p", "hint warn", "Las fotos todavía no están configuradas en el servidor (faltan las variables CLOUDINARY_* en Render). Podés ver el panel, pero no subir fotos hasta configurarlas."));
    }
    var list = el("div", "photo-list");
    list.style.cssText = "display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:14px;margin-top:14px";
    imgs.forEach(function (im, idx) {
      var box = el("div", "photo-item");
      box.style.cssText = "border:1px solid var(--line);border-radius:var(--radius);padding:10px;background:var(--white)";
      var src = thumb(im.url, 360);
      if (src) {
        var img = el("img"); img.src = src; img.alt = "Foto " + (idx + 1) + " de " + p.name; img.loading = "lazy";
        img.style.cssText = "width:100%;aspect-ratio:1/1;object-fit:cover;display:block;border-radius:4px;background:#eee";
        box.appendChild(img);
      }
      var top = el("div", "");
      top.style.cssText = "margin-top:8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap";
      top.appendChild(idx === 0 ? G.badge("Principal", "ok") : el("span", "muted", "Foto " + (idx + 1)));
      box.appendChild(top);
      var sel = el("select"); sel.setAttribute("aria-label", "Color de la foto " + (idx + 1)); sel.style.cssText = "width:100%;margin-top:8px";
      var o0 = el("option", "", "Sin color asociado"); o0.value = ""; sel.appendChild(o0);
      (p.variants || []).forEach(function (v) { if (v.color) { var o = el("option", "", v.color); o.value = v.color; sel.appendChild(o); } });
      sel.value = im.color || "";
      box.appendChild(sel);
      var acts = el("div", ""); acts.style.cssText = "margin-top:8px;display:flex;gap:6px;flex-wrap:wrap";
      var bUp = btn("↑", "btn-ghost"), bDown = btn("↓", "btn-ghost"), bMain = btn("Hacer principal", "btn-ghost"), bDel = btn("Eliminar", "btn-ghost");
      bUp.setAttribute("aria-label", "Subir foto " + (idx + 1)); bDown.setAttribute("aria-label", "Bajar foto " + (idx + 1));
      bUp.disabled = idx === 0; bDown.disabled = idx === imgs.length - 1; bMain.disabled = idx === 0;
      var all = [bUp, bDown, bMain, bDel];
      bUp.addEventListener("click", function () { send(ctx, p, "/images/" + im.id + "/move", { direction: "up" }, msg, "Orden guardado.", all); });
      bDown.addEventListener("click", function () { send(ctx, p, "/images/" + im.id + "/move", { direction: "down" }, msg, "Orden guardado.", all); });
      bMain.addEventListener("click", function () {
        if (!window.confirm("¿Hacer principal la foto " + (idx + 1) + "?")) return;
        send(ctx, p, "/images/" + im.id + "/main", {}, msg, "Foto principal cambiada.", all);
      });
      bDel.addEventListener("click", function () {
        if (!window.confirm("¿Eliminar la foto " + (idx + 1) + " de “" + p.name + "”?\n\nSe borra también del almacenamiento y no se puede recuperar.")) return;
        send(ctx, p, "/images/" + im.id + "/delete", {}, msg, "Foto eliminada.", all);
      });
      sel.addEventListener("change", function () {
        send(ctx, p, "/images/" + im.id + "/color", { color: sel.value === "" ? null : sel.value }, msg, "Color de la foto guardado.", all.concat([sel]));
      });
      append(acts, bUp, bDown, bMain, bDel);
      box.appendChild(acts);
      list.appendChild(box);
    });
    if (imgs.length) card.appendChild(list);
    else append(card, el("p", "readonly-note", "Este producto todavía no tiene fotos cargadas desde el panel."));

    // subida
    var up = el("div", "form-row");
    var fi = el("input"); fi.type = "file"; fi.id = "photo-file"; fi.accept = "image/jpeg,image/png,image/webp"; fi.multiple = true;
    fi.disabled = !p.photosConfigured || imgs.length >= (p.maxImages || 10);
    var lab = el("label", "", "Agregar fotos"); lab.setAttribute("for", "photo-file");
    var bUpload = btn("Subir fotos", ""); bUpload.id = "photo-upload"; bUpload.disabled = fi.disabled;
    append(up, lab, fi, el("br"), bUpload);
    up.style.marginTop = "16px";
    card.appendChild(up);
    var prog = el("p", "hint", ""); prog.id = "photo-progress"; prog.hidden = true; card.appendChild(prog);
    bUpload.addEventListener("click", function () {
      var files = Array.prototype.slice.call(fi.files || []);
      if (!files.length) { setMsg(msg, "Elegí al menos una foto.", true); return; }
      var room = (p.maxImages || 10) - imgs.length;
      if (files.length > room) { setMsg(msg, "Solo entran " + room + " foto" + (room === 1 ? "" : "s") + " más en este producto.", true); return; }
      for (var i = 0; i < files.length; i++) {
        if (["image/jpeg", "image/png", "image/webp"].indexOf(files[i].type) < 0) { setMsg(msg, "“" + files[i].name.slice(0, 40) + "”: solo se aceptan JPG, PNG o WEBP.", true); return; }
        if (files[i].size > MAX_RAW_BYTES) { setMsg(msg, "“" + files[i].name.slice(0, 40) + "”: pesa demasiado (máximo 25 MB).", true); return; }
      }
      uploadAll(files);
    });
    function resize(file) {
      return createImageBitmap(file).then(function (bmp) {
        var scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
        var w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
        var c = document.createElement("canvas"); c.width = w; c.height = h;
        var g = c.getContext("2d"); g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
        if (bmp.close) bmp.close();
        return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error("resize")); }, "image/jpeg", 0.86); });
      });
    }
    function uploadOne(file, n, total) {
      prog.textContent = "Subiendo foto " + n + " de " + total + "…";
      return resize(file).then(function (blob) {
        return api("/admin/products/" + enc(p.id) + "/images/sign", { method: "POST", body: {} }).then(function (s) {
          if (G.handleExpired(s)) throw new Error("expired");
          if (!s.ok) throw new Error(s.data.error || "No se pudo preparar la subida.");
          var u = s.data.upload, fd = new FormData();
          fd.append("file", blob, "foto.jpg"); fd.append("api_key", u.apiKey); fd.append("timestamp", String(u.timestamp));
          fd.append("signature", u.signature); fd.append("folder", u.folder); fd.append("allowed_formats", u.allowedFormats);
          return fetch(u.url, { method: "POST", body: fd, credentials: "omit", referrerPolicy: "no-referrer" });
        });
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (!r.ok || !j.public_id) throw new Error("El almacenamiento rechazó la foto" + (j && j.error && j.error.message ? ": " + String(j.error.message).slice(0, 80) : "") + ".");
          return api("/admin/products/" + enc(p.id) + "/images", { method: "POST", body: { publicId: j.public_id, format: j.format, version: j.version } });
        });
      }).then(function (r) {
        if (G.handleExpired(r)) throw new Error("expired");
        if (!r.ok) throw new Error(r.data.error || "No se pudo registrar la foto.");
        return r.data.product;
      });
    }
    function uploadAll(files) {
      bUpload.disabled = true; fi.disabled = true; prog.hidden = false; setMsg(msg, "");
      var last = null, done = 0;
      files.reduce(function (chain, f, i) {
        return chain.then(function () { return uploadOne(f, i + 1, files.length).then(function (prod) { last = prod; done++; }); });
      }, Promise.resolve()).then(function () {
        ctx.render(last, done + " foto" + (done === 1 ? "" : "s") + " subida" + (done === 1 ? "" : "s") + ".");
      }).catch(function (err) {
        if (err && err.message === "expired") return;
        prog.hidden = true; bUpload.disabled = false; fi.disabled = false;
        setMsg(msg, (done ? done + " foto(s) subida(s). " : "") + (err && err.message ? err.message : "No se pudo subir la foto.") + " Probá de nuevo.", true);
        if (done) setTimeout(function () { ctx.reload(p.id); }, 0);
      });
    }
    card.appendChild(msg);
    return card;
  }

  // ======================= STOCK POR TALLE =======================
  function sizeStockCard(p, ctx) {
    var card = el("div", "card");
    card.id = "card-size-stock";
    append(card, el("h2", "", "Stock por talle"));
    var sizes = p.sizes || [];
    var msg = msgEl();
    append(card, el("p", "muted", "Cada color puede tener su propio stock en cada talle. Cuando un color usa stock por talle, la tienda muestra y descuenta el stock del talle elegido, y el stock total del color es la suma de sus talles. Mientras un color no tenga stock por talle, la tienda sigue como antes (talle informativo)."));
    var wrap = el("div", "table-wrap"), table = el("table", "items-table"), head = el("thead"), hr = el("tr");
    ["Color", "Total"].concat(sizes).concat([""]).forEach(function (t) { hr.appendChild(el("th", "", t)); });
    head.appendChild(hr); table.appendChild(head);
    var tb = el("tbody");
    (p.variants || []).forEach(function (v) {
      if (!v.color) return;
      var tracked = !!v.sizeStock;
      var cur = {};
      if (tracked) v.sizeStock.forEach(function (s) { cur[s.size] = s.stock; });
      var tr = el("tr");
      function td(label, content) { var c = el("td"); c.setAttribute("data-label", label); if (typeof content === "string") c.textContent = content; else c.appendChild(content); tr.appendChild(c); return c; }
      td("Color", v.color + (tracked ? "" : " (sin stock por talle)"));
      td("Total", String(v.stock));
      var inputs = {};
      sizes.forEach(function (s) {
        var i = numInput(tracked ? cur[s] : "", (tracked ? "Stock " : "Stock inicial ") + v.color + " talle " + s);
        inputs[s] = i; td("Talle " + s, i);
      });
      var save = btn(tracked ? "Guardar" : "Activar y guardar", "");
      td("", save).className = "cell-action";
      save.addEventListener("click", function () {
        var stocks = {}, total = 0;
        for (var k = 0; k < sizes.length; k++) {
          var n = intOrNull(inputs[sizes[k]].value);
          if (n === null) { setMsg(msg, "Cargá un número entero (0 o más) en todos los talles de " + v.color + ".", true); return; }
          stocks[sizes[k]] = n; total += n;
        }
        var text = tracked
          ? "¿Guardar el stock por talle de “" + p.name + "” (" + v.color + ")?\n\nTotal: " + v.stock + " → " + total
          : "¿Activar el stock por talle de “" + p.name + "” (" + v.color + ")?\n\nEl stock total de este color pasa de " + v.stock + " a " + total + " (la suma de los talles que cargaste).";
        if (!window.confirm(text)) return;
        send(ctx, p, "/size-stock", { variantId: v.id, stocks: stocks, from: tracked ? cur : null }, msg, "Stock por talle guardado y registrado.", [save]);
      });
      tb.appendChild(tr);
    });
    table.appendChild(tb); wrap.appendChild(table); card.appendChild(wrap);

    // lista de talles
    var f = el("form"); f.noValidate = true; f.style.marginTop = "16px";
    var iS = el("input"); iS.type = "text"; iS.maxLength = 80; iS.value = sizes.join(", "); iS.autocomplete = "off";
    var bS = btn("Guardar talles", ""); bS.type = "submit";
    append(f, field("Talles del producto (separados por coma, en el orden en que se muestran)", iS, "sizes-input"), bS);
    append(card, f);
    append(card, el("p", "hint", "Al agregar un talle, nace con stock 0 en los colores que ya usan stock por talle. Para quitar un talle hay que dejarlo en 0 primero."));
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var list = iS.value.split(",").map(function (x) { return x.replace(/\s+/g, " ").trim(); }).filter(Boolean);
      if (list.join("|") === sizes.join("|")) { setMsg(msg, "Los talles ya son esos.", true); return; }
      if (!window.confirm("¿Cambiar los talles de “" + p.name + "”?\n\nAntes: " + sizes.join(", ") + "\nAhora: " + list.join(", "))) return;
      send(ctx, p, "/sizes", { sizes: list }, msg, "Talles guardados y registrados.", [bS]);
    });
    card.appendChild(msg);
    return card;
  }

  // ======================= COLORES (variantes) =======================
  function variantsCard(p, ctx) {
    var card = el("div", "card");
    card.id = "card-variants";
    append(card, el("h2", "", "Colores" + (p.mode === "color-qty" ? " y talle único" : "")));
    var msg = msgEl();
    append(card, el("p", "muted", "Podés cambiar el nombre y el tono de un color, agregar colores nuevos y quitar los que nunca se vendieron. Un color con ventas no se puede quitar (si no querés venderlo más, ponele stock 0). El código interno del producto y de cada color no cambia."));
    var tracked = (p.variants || []).some(function (v) { return !!v.sizeStock; });
    (p.variants || []).forEach(function (v, vi) {
      if (!v.color) return;
      var row = el("div", "form-row");
      row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center";
      var n = el("input"); n.type = "text"; n.maxLength = 30; n.value = v.color; n.setAttribute("aria-label", "Nombre del color " + v.color); n.style.cssText = "flex:2 1 160px;min-width:0";
      var h = el("input"); h.type = "color"; h.value = (v.colorHex || "#000000").toLowerCase(); h.setAttribute("aria-label", "Tono de " + v.color); h.style.cssText = "width:56px;height:42px;padding:2px;flex:0 0 auto";
      var info = el("span", "muted", v.orders ? v.orders + " en pedidos" : "sin ventas"); info.style.flex = "0 0 auto";
      var save = btn("Guardar", ""), del = btn("Quitar", "btn-ghost");
      del.disabled = v.orders > 0 || (p.variants || []).length <= 1;
      if (del.disabled) del.title = v.orders > 0 ? "Tiene ventas: no se puede quitar" : "El producto tiene que conservar al menos un color";
      append(row, n, h, info, save, del);
      save.addEventListener("click", function () {
        var name = n.value.replace(/\s+/g, " ").trim(), hex = h.value;
        if (name === v.color && hex.toLowerCase() === String(v.colorHex).toLowerCase()) { setMsg(msg, "No hay cambios en " + v.color + ".", true); return; }
        if (!window.confirm("¿Guardar los cambios del color “" + v.color + "”" + (name !== v.color ? " → “" + name + "”" : "") + "?")) return;
        send(ctx, p, "/variants/" + v.id + "/edit", { name: name, hex: hex, from: { name: v.color, hex: v.colorHex } }, msg, "Color guardado y registrado.", [save, del]);
      });
      del.addEventListener("click", function () {
        var t = window.prompt("Vas a QUITAR el color “" + v.color + "” de “" + p.name + "” (stock " + v.stock + "). No se puede deshacer.\n\nEscribí ELIMINAR para confirmar:");
        if (t !== "ELIMINAR") { if (t !== null) setMsg(msg, "No se quitó el color: la confirmación no coincide.", true); return; }
        send(ctx, p, "/variants/" + v.id + "/delete", { confirm: "ELIMINAR" }, msg, "Color quitado y registrado.", [save, del]);
      });
      card.appendChild(row);
    });
    // agregar color
    var add = el("form"); add.noValidate = true; add.style.marginTop = "18px";
    append(add, el("h3", "", "Agregar un color"));
    var an = el("input"); an.type = "text"; an.maxLength = 30; an.placeholder = "Nombre del color"; an.id = "newcolor-name";
    var ah = el("input"); ah.type = "color"; ah.value = "#000000"; ah.id = "newcolor-hex"; ah.style.cssText = "width:56px;height:42px;padding:2px";
    append(add, field("Nombre", an, "newcolor-name-f"), field("Tono", ah, "newcolor-hex-f"));
    var sizeIn = {}, stockIn = null;
    if (tracked && (p.sizes || []).length) {
      append(add, el("p", "hint", "Este producto usa stock por talle: cargá el stock de cada talle."));
      (p.sizes || []).forEach(function (s) { var i = numInput("", "Stock inicial talle " + s); sizeIn[s] = i; append(add, field("Talle " + s, i, "newcolor-size-" + s.replace(/[^A-Za-z0-9]/g, "_"))); });
    } else {
      stockIn = numInput("", "Stock inicial"); append(add, field("Stock inicial", stockIn, "newcolor-stock"));
    }
    var bAdd = btn("Agregar color", ""); bAdd.type = "submit"; add.appendChild(bAdd);
    add.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var name = an.value.replace(/\s+/g, " ").trim();
      if (!name) { setMsg(msg, "Escribí el nombre del color.", true); return; }
      var body = { name: name, hex: ah.value };
      if (stockIn) { var s0 = intOrNull(stockIn.value); if (s0 === null) { setMsg(msg, "Cargá el stock inicial (número entero, 0 o más).", true); return; } body.stock = s0; }
      else {
        body.stocks = {};
        for (var k in sizeIn) { var sv = intOrNull(sizeIn[k].value); if (sv === null) { setMsg(msg, "Cargá el stock de todos los talles.", true); return; } body.stocks[k] = sv; }
      }
      if (!window.confirm("¿Agregar el color “" + name + "” a “" + p.name + "”?")) return;
      send(ctx, p, "/variants", body, msg, "Color agregado y registrado.", [bAdd]);
    });
    card.appendChild(add);

    if (p.mode === "color-qty") {
      var tf = el("form"); tf.noValidate = true; tf.style.marginTop = "18px";
      var ti = el("input"); ti.type = "text"; ti.maxLength = 30; ti.value = p.talle || "";
      var tb = btn("Guardar talle", ""); tb.type = "submit";
      append(tf, field("Talle único", ti, "talle-input"), tb);
      tf.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var t = ti.value.replace(/\s+/g, " ").trim();
        if (t === (p.talle || "")) { setMsg(msg, "El talle ya es ese.", true); return; }
        if (!window.confirm("¿Cambiar el talle único de “" + p.name + "” a “" + t + "”?")) return;
        send(ctx, p, "/sizes", { talle: t }, msg, "Talle guardado y registrado.", [tb]);
      });
      card.appendChild(tf);
    }
    card.appendChild(msg);
    return card;
  }

  // ======================= ELIMINAR =======================
  function dangerCard(p, ctx) {
    var card = el("div", "card");
    card.id = "card-delete";
    append(card, el("h2", "", "Eliminar producto"));
    var msg = msgEl();
    var b = btn("Eliminar producto", "btn-ghost");
    b.id = "delete-product";
    if (p.orderCount > 0) {
      append(card, el("p", "hint warn", "Este producto tiene " + p.orderCount + " ítem" + (p.orderCount === 1 ? "" : "s") + " en pedidos, por eso no se puede eliminar (se perdería el historial de ventas). Para sacarlo de la tienda, desactivalo en la tarjeta “Visibilidad”."));
      b.disabled = true;
    } else {
      append(card, el("p", "muted", "Borra el producto, sus colores, su stock y sus fotos de forma definitiva. Solo se puede si nunca estuvo en un pedido. Si querés ocultarlo sin perder nada, desactivalo."));
    }
    card.appendChild(b);
    b.addEventListener("click", function () {
      var t = window.prompt("Vas a ELIMINAR “" + p.name + "” de forma definitiva. No se puede deshacer.\n\nEscribí ELIMINAR para confirmar:");
      if (t !== "ELIMINAR") { if (t !== null) setMsg(msg, "No se eliminó: la confirmación no coincide.", true); return; }
      b.disabled = true; setMsg(msg, "");
      api("/admin/products/" + enc(p.id) + "/delete", { method: "POST", body: { confirm: "ELIMINAR" } }).then(function (r) {
        if (G.handleExpired(r)) return;
        if (r.ok) { ctx.deleted(p); return; }
        b.disabled = false;
        setMsg(msg, r.data.error || "No se pudo eliminar.", true);
        if (r.status === 409) setTimeout(function () { ctx.reload(p.id, r.data.error); }, 0);
      }).catch(function () { b.disabled = false; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
    });
    card.appendChild(msg);
    return card;
  }

  window.GSCatalogExtra = {
    cards: function (p, ctx) {
      var out = [photosCard(p, ctx)];
      if (p.mode === "color-size-pending") out.push(sizeStockCard(p, ctx));
      if (p.mode === "color-size-pending" || p.mode === "color-only" || p.mode === "color-qty") out.push(variantsCard(p, ctx));
      out.push(dangerCard(p, ctx));
      return out;
    }
  };
})();
