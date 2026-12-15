/* Panel de administración GRIP SPORTS — módulo SEO (independiente de los demás).
   Genera, con el catálogo ACTUAL de la tienda (la misma API pública que ven los clientes), las páginas que lee Google:
   /p/<producto>/, /c/<categoría>/, sitemap.xml y robots.txt, y las entrega en un ZIP para subir a GitHub.
   No escribe nada en la base de datos ni en el sitio: solo lee el catálogo público y arma un archivo en tu navegador.
   Las plantillas son las mismas que usa backend/scripts/generar-seo.js (hay una prueba que compara ambas salidas). */
(function () {
  "use strict";
  var G = window.GSAdmin;
  if (!G) return;
  var el = G.el, append = G.append, clear = G.clear, setMsg = G.setMsg, api = G.api;
  var SITE = "https://gripmedias.com.ar";
  var ID_RE = /^[a-z0-9][a-z0-9-]{0,99}$/;

  // ---------- plantillas ----------
  function esc(v) { return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
  function slug(n) { return String(n).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""); }
  function ars(n) { return "$ " + Number(n).toLocaleString("es-AR"); }
  function inStock(p) {
    if (Array.isArray(p.colors) && p.colors.length) return p.colors.some(function (c) { return Number(c.stockTotal !== undefined ? c.stockTotal : c.stock) > 0; });
    if (typeof p.stockTotal === "number") return p.stockTotal > 0;
    if (typeof p.available === "boolean") return p.available;
    return typeof p.stock === "number" ? p.stock > 0 : true;
  }
  function image(p) {
    var im = Array.isArray(p.images) && p.images.filter(function (i) { return i && typeof i.url === "string" && /^https:\/\/res\.cloudinary\.com\//.test(i.url); })[0];
    return im ? im.url : null;
  }
  function shortDesc(p) { return (p.description && String(p.description).trim() ? String(p.description).trim() : p.name + " de " + (p.brand || "GRIP SPORTS") + ". " + p.category + ". Envíos a todo el país.").replace(/\s+/g, " ").slice(0, 155); }
  function head(o) {
    return '<!DOCTYPE html>\n<html lang="es-AR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(o.title) + '</title>\n' +
      '<meta name="description" content="' + esc(o.desc) + '">\n<link rel="canonical" href="' + esc(o.url) + '">\n<meta name="robots" content="index, follow, max-image-preview:large">\n' +
      '<meta property="og:type" content="' + o.type + '">\n<meta property="og:site_name" content="GRIP SPORTS">\n<meta property="og:locale" content="es_AR">\n<meta property="og:title" content="' + esc(o.title) + '">\n' +
      '<meta property="og:description" content="' + esc(o.desc) + '">\n<meta property="og:url" content="' + esc(o.url) + '">\n' +
      (o.img ? '<meta property="og:image" content="' + esc(o.img) + '">\n<meta name="twitter:image" content="' + esc(o.img) + '">\n' : "") +
      '<meta name="twitter:card" content="' + (o.img ? "summary_large_image" : "summary") + '">\n<meta name="twitter:title" content="' + esc(o.title) + '">\n' +
      '<script type="application/ld+json">' + JSON.stringify(o.ld).replace(/</g, "\\u003c") + '</script>\n' +
      '<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;color:#18150F;background:#F4F0E6;line-height:1.5}a{color:#18150F}.btn{display:inline-block;background:#18150F;color:#F4F0E6;padding:12px 18px;text-decoration:none;border-radius:3px;margin-top:12px}img{max-width:100%;height:auto}</style>\n</head>\n<body>\n';
  }
  function productPage(p) {
    var url = SITE + "/p/" + p.id + "/", target = "/#/producto/" + p.id, desc = shortDesc(p), img = image(p);
    var offers = { "@type": "Offer", url: url, priceCurrency: "ARS", price: String(p.price), availability: inStock(p) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", itemCondition: "https://schema.org/NewCondition" };
    if (p.offer && p.offer.endsAt) offers.priceValidUntil = String(p.offer.endsAt).slice(0, 10);
    var ld = { "@context": "https://schema.org", "@type": "Product", name: p.name, description: desc, sku: p.id, category: p.category };
    if (p.brand) ld.brand = { "@type": "Brand", name: p.brand };
    if (img) ld.image = [img];
    ld.offers = offers;
    var crumbs = { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Inicio", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: p.category, item: SITE + "/c/" + slug(p.category) + "/" },
      { "@type": "ListItem", position: 3, name: p.name, item: url }] };
    return head({ title: p.name + " — " + p.category + " | GRIP SPORTS", desc: desc, url: url, type: "product", img: img, ld: [ld, crumbs] }) + "<main>\n" +
      '<p><a href="/">GRIP SPORTS</a> › <a href="/c/' + slug(p.category) + '/">' + esc(p.category) + "</a></p>\n<h1>" + esc(p.name) + "</h1>\n" +
      (img ? '<img src="' + esc(img) + '" alt="' + esc(p.name) + '" width="600">\n' : "") +
      "<p><strong>" + ars(p.price) + "</strong>" + (p.comparePrice ? " <s>" + ars(p.comparePrice) + "</s>" : "") + " — " + (inStock(p) ? "Disponible" : "Sin stock") + "</p>\n<p>" + esc(p.description || desc) + "</p>\n" +
      "<p>10% de descuento pagando por transferencia. Envíos a todo el país.</p>\n" +
      '<a class="btn" href="' + target + '">Ver en la tienda y comprar</a>\n</main>\n<script>location.replace(' + JSON.stringify(target) + ");</script>\n</body>\n</html>\n";
  }
  function categoryPage(cat, list) {
    var url = SITE + "/c/" + slug(cat) + "/", target = "/#/tienda/" + encodeURIComponent(cat);
    var desc = ("Comprá " + cat.toLowerCase() + " en GRIP SPORTS. Indumentaria y accesorios deportivos con envíos a todo el país.").slice(0, 155);
    var ld = { "@context": "https://schema.org", "@type": "CollectionPage", name: cat, url: url, description: desc, mainEntity: { "@type": "ItemList", itemListElement: list.map(function (p, i) { return { "@type": "ListItem", position: i + 1, url: SITE + "/p/" + p.id + "/", name: p.name }; }) } };
    return head({ title: cat + " | GRIP SPORTS", desc: desc, url: url, type: "website", img: null, ld: ld }) + "<main>\n" +
      '<p><a href="/">GRIP SPORTS</a></p>\n<h1>' + esc(cat) + "</h1>\n<ul>\n" +
      list.map(function (p) { return '<li><a href="/p/' + p.id + '/">' + esc(p.name) + "</a> — " + ars(p.price) + "</li>"; }).join("\n") +
      '\n</ul>\n<a class="btn" href="' + target + '">Ver la categoría en la tienda</a>\n</main>\n<script>location.replace(' + JSON.stringify(target) + ");</script>\n</body>\n</html>\n";
  }
  /* products: respuesta de GET /products → [{ path, text }] */
  function build(products, today) {
    var all = products.filter(function (p) { return p && p.active !== false && ID_RE.test(p.id) && p.name && p.category && Number(p.price) > 0; });
    var cats = []; all.forEach(function (p) { if (cats.indexOf(p.category) < 0) cats.push(p.category); });
    var files = [];
    all.forEach(function (p) { files.push({ path: "p/" + p.id + "/index.html", text: productPage(p) }); });
    cats.forEach(function (c) { files.push({ path: "c/" + slug(c) + "/index.html", text: categoryPage(c, all.filter(function (p) { return p.category === c; })) }); });
    var urls = [[SITE + "/", "1.0"]].concat(cats.map(function (c) { return [SITE + "/c/" + slug(c) + "/", "0.8"]; }), all.map(function (p) { return [SITE + "/p/" + p.id + "/", "0.7"]; }));
    files.push({ path: "sitemap.xml", text: '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls.map(function (u) { return "  <url><loc>" + esc(u[0]) + "</loc><lastmod>" + today + "</lastmod><priority>" + u[1] + "</priority></url>"; }).join("\n") + "\n</urlset>\n" });
    files.push({ path: "robots.txt", text: "User-agent: *\nAllow: /\nDisallow: /admin/\n\nSitemap: " + SITE + "/sitemap.xml\n" });
    return { files: files, products: all, categories: cats };
  }

  // ---------- ZIP (sin compresión) ----------
  var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files, now) {
    var enc = new TextEncoder(), chunks = [], central = [], offset = 0;
    var time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(function (f) {
      var name = enc.encode(f.path), data = enc.encode(f.text), crc = crc32(data);
      var lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      chunks.push(new Uint8Array(lh.buffer), name, data);
      var ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + data.length;
    });
    var csize = central.reduce(function (s, c) { return s + c.length; }, 0);
    var end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob(chunks.concat(central, [new Uint8Array(end.buffer)]), { type: "application/zip" });
  }
  function argToday() { var d = new Date(Date.now() - 3 * 3600 * 1000); return d.toISOString().slice(0, 10); }

  window.GSSeo = {
    _build: build, _zip: zip,
    show: function (box) {
      var card = el("div", "card");
      append(card, el("h1", "", "SEO — páginas para Google"), el("p", "muted", "Genera las páginas que Google puede indexar (una por producto y una por categoría), el sitemap y el robots.txt, usando el catálogo ACTUAL de la tienda: nombres, categorías, precios, ofertas vigentes, stock y fotos tal como están hoy. No cambia nada del sitio por sí solo: te descarga un ZIP que vos subís a GitHub."));
      var ol = el("ol", "plain");
      ["Tocá “Generar páginas SEO” y se descarga seo-gripsports.zip.", "Descomprimilo en tu computadora (quedan las carpetas p y c y los archivos sitemap.xml y robots.txt).",
        "En GitHub, repositorio del frontend (gripmedias): Add file → Upload files → arrastrá esas carpetas y archivos → Commit changes. Si en GitHub ya existen las carpetas p y c, borralas antes (así no quedan páginas de productos que ya no existen).",
        "Vercel publica solo. La primera vez, en Google Search Console agregá el sitemap: https://gripmedias.com.ar/sitemap.xml.",
        "Repetí este proceso cuando cambien productos, precios o categorías."].forEach(function (t) { ol.appendChild(el("li", "", t)); });
      append(card, ol);
      var btn = el("button", "btn", "Generar páginas SEO"); btn.type = "button"; btn.id = "seo-go";
      var msg = el("p", "msg"); msg.hidden = true; msg.id = "seo-msg";
      var out = el("div", ""); out.id = "seo-out";
      append(card, btn, msg, out); append(box, card);
      btn.addEventListener("click", function () {
        btn.disabled = true; setMsg(msg, "Leyendo el catálogo actual…", "ok"); clear(out);
        api("/products").then(function (r) {
          btn.disabled = false;
          if (G.handleExpired(r)) return;
          if (!r.ok || !Array.isArray(r.data.products)) { setMsg(msg, "No se pudo leer el catálogo. Probá de nuevo en un minuto.", true); return; }
          var res = build(r.data.products, argToday());
          if (!res.products.length) { setMsg(msg, "El catálogo no tiene productos activos: no se generó nada.", true); return; }
          var blob = zip(res.files, new Date());
          var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "seo-gripsports.zip"; a.rel = "noopener"; document.body.appendChild(a); a.click();
          setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
          setMsg(msg, "Listo: " + res.products.length + " productos y " + res.categories.length + " categorías. Se descargó seo-gripsports.zip.", "ok");
          var tw = el("div", "table-wrap"), tb = el("table"), th = el("thead"), hr = el("tr"), tbd = el("tbody");
          ["Producto", "Categoría", "Precio", "Estado"].forEach(function (h) { hr.appendChild(el("th", "", h)); }); th.appendChild(hr);
          res.products.forEach(function (p) { var tr = el("tr"); [p.name, p.category, G.fmtMoney(p.price) + (p.offer ? " (oferta)" : ""), inStock(p) ? "Disponible" : "Sin stock"].forEach(function (x) { tr.appendChild(el("td", "", x)); }); tbd.appendChild(tr); });
          append(tb, th, tbd); append(tw, tb); append(out, el("h2", "", "Incluido en el ZIP"), tw);
        }).catch(function () { btn.disabled = false; setMsg(msg, "No se pudo conectar con el servidor. Probá de nuevo.", true); });
      });
    }
  };
})();
