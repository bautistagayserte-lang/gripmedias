/* GRIP SPORTS — capa de animaciones (motion.js)
   Solo agrega clases y efectos visuales. NO lee ni modifica el carrito, los pedidos,
   el stock, los productos ni las llamadas a la API. Si este archivo falla o se quita,
   la tienda funciona exactamente igual (sin animaciones). */
(function () {
  "use strict";
  var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function reduced() { return !!(mq && mq.matches); }
  var hasIO = "IntersectionObserver" in window;
  var root = document.getElementById("app-root");

  /* ---------- revelado al hacer scroll ---------- */
  var io = hasIO ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (!en.isIntersecting) return;
      var el = en.target;
      if (el.__kids) el.__kids.forEach(function (k) { k.classList.add("m-in"); });
      if (el.hasAttribute("data-animate")) el.classList.add("in-view");
      el.classList.add("m-in");
      io.unobserve(el);
    });
  }, { threshold: 0.1, rootMargin: "0px 0px -5% 0px" }) : null;

  function tag(el, kind, delay) {
    if (!el || el.getAttribute("data-m")) return;
    el.setAttribute("data-m", "1");
    if (el.parentElement && el.parentElement.closest(".m-reveal")) return; // ya se anima dentro de un contenedor
    el.classList.add("m-reveal");
    if (kind) el.classList.add("m-" + kind);
    if (delay) el.style.setProperty("--md", Math.min(delay, 480) + "ms");
    if (io) io.observe(el); else el.classList.add("m-in");
  }
  function each(scope, sel, fn) {
    Array.prototype.forEach.call(scope.querySelectorAll(sel), fn);
  }
  function colCount(grid) {
    try {
      var n = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length;
      return n > 0 ? n : 1;
    } catch (e) { return 1; }
  }

  function scan(scope) {
    var animate = !reduced();
    /* tarjetas: el sistema original las deja invisibles al filtrar/buscar; acá se revelan siempre */
    each(scope, ".grid", function (grid) {
      var cols = colCount(grid);
      Array.prototype.forEach.call(grid.children, function (card, i) {
        if (card.getAttribute("data-m")) return;
        card.setAttribute("data-m", "1");
        if (card.hasAttribute("data-animate")) {
          card.style.setProperty("--md", (i % cols) * 70 + "ms");
          if (io && animate) io.observe(card); else card.classList.add("in-view");
        }
      });
    });
    each(scope, "[data-animate]:not([data-m])", function (c) {
      c.setAttribute("data-m", "1");
      if (io && animate) io.observe(c); else c.classList.add("in-view");
    });
    if (!animate) return;

    each(scope, ".hero", function (h) {
      tag(h.querySelector(".eyebrow"), "fade", 0);
      tag(h.querySelector("h1"), "title", 90);
      tag(h.querySelector("p.lead"), "", 230);
      tag(h.querySelector(".hero-ctas"), "", 350);
      tag(h.querySelector(".hero-logo-wrap"), "scale", 200);
    });
    each(scope, ".section-head", function (sh) {
      Array.prototype.forEach.call(sh.children, function (c, i) {
        if (c.querySelector("h2")) { // contenedor con título + texto
          tag(c.querySelector("h2"), "title", 0);
          Array.prototype.forEach.call(c.children, function (cc, j) { if (cc.tagName !== "H2") tag(cc, "", 120 + j * 60); });
        } else tag(c, c.tagName === "H2" ? "title" : "", i * 110);
      });
    });
    each(scope, ".chip-row", function (row) { // las categorías aparecen juntas (la fila puede desplazarse)
      if (row.getAttribute("data-m")) return;
      row.setAttribute("data-m", "1");
      var kids = [];
      Array.prototype.forEach.call(row.children, function (c, i) {
        c.setAttribute("data-m", "1");
        c.classList.add("m-reveal", "m-fade");
        c.style.setProperty("--md", Math.min(120 + i * 45, 480) + "ms");
        kids.push(c);
      });
      row.__kids = kids;
      if (io) io.observe(row); else kids.forEach(function (k) { k.classList.add("m-in"); });
    });
    each(scope, ".summary-box, .info-block, .empty-state, .cart-item", function (el) {
      var sib = Array.prototype.indexOf.call(el.parentElement ? el.parentElement.children : [], el);
      tag(el, "", Math.max(0, sib) * 80);
    });
    each(scope, ".pd-grid > *", function (el, i) { tag(el, i === 0 ? "scale" : "", i * 140); });
    each(scope, "h1, h2", function (h) { tag(h, "title", 0); });
    each(scope, "img", prepImage);
  }

  /* ---------- imágenes: fundido al cargar ---------- */
  function prepImage(img) {
    if (img.getAttribute("data-mi")) return;
    img.setAttribute("data-mi", "1");
    if (img.closest(".logo-halo") || (img.complete && img.naturalWidth)) return;
    img.classList.add("m-img", "m-img-wait");
    var done = function () { img.classList.remove("m-img-wait"); };
    img.addEventListener("load", done, { once: true });
    img.addEventListener("error", done, { once: true });
    setTimeout(done, 6000);
  }

  /* ---------- observa los cambios del contenido (rutas, filtros, búsqueda) ---------- */
  function start() {
    root = document.getElementById("app-root");
    if (root && "MutationObserver" in window) {
      new MutationObserver(function () { scan(root); }).observe(root, { childList: true, subtree: true });
      scan(root);
    }
    var foot = document.querySelector("footer.site");
    if (foot && !reduced()) {
      each(foot, ".footer-grid > div", function (d, i) { tag(d, "", i * 90); });
      tag(foot.querySelector(".foot-bottom"), "fade", 0);
    }
    var hdr = document.querySelector("header.site"), tick = false;
    function onScroll() {
      if (tick) return; tick = true;
      requestAnimationFrame(function () { tick = false; if (hdr) hdr.classList.toggle("m-scrolled", (window.pageYOffset || 0) > 6); });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------- onda al hacer clic en botones ---------- */
  document.addEventListener("pointerdown", function (e) {
    if (reduced() || !e.target.closest) return;
    var b = e.target.closest(".btn");
    if (!b || b.disabled) return;
    var r = b.getBoundingClientRect();
    b.style.setProperty("--rx", (e.clientX - r.left) + "px");
    b.style.setProperty("--ry", (e.clientY - r.top) + "px");
    b.classList.remove("m-rip"); void b.offsetWidth; b.classList.add("m-rip");
    setTimeout(function () { b.classList.remove("m-rip"); }, 700);
  }, { passive: true });

  /* ---------- efecto "volar al carrito" ---------- */
  function cartText() { var c = document.getElementById("cart-count"); return c ? c.textContent : ""; }
  function cartIcon() { return document.querySelector('header.site a[href="#/carrito"]'); }
  function hit() {
    var ic = cartIcon(); if (!ic) return;
    ic.classList.remove("m-cart-hit"); void ic.offsetWidth; ic.classList.add("m-cart-hit");
    setTimeout(function () { ic.classList.remove("m-cart-hit"); }, 900);
  }
  function sourceImage() {
    var g = document.querySelector(".gallery");
    if (g) {
      var gr = g.getBoundingClientRect(), list = g.querySelectorAll("img"), found = null;
      for (var i = 0; i < list.length; i++) {
        var r = list[i].getBoundingClientRect(), cx = r.left + r.width / 2;
        if (cx > gr.left && cx < gr.right) { found = list[i]; break; }
      }
      if (found) return found;
    }
    return document.querySelector(".pd-img img");
  }
  function fly(btn) {
    var ic = cartIcon();
    if (!ic || !ic.animate) { hit(); return; }
    var img = sourceImage(), size = 84, from;
    if (img) {
      var ir = img.getBoundingClientRect();
      from = { x: ir.left + ir.width / 2, y: ir.top + ir.height / 2 };
      // si la foto está fuera de pantalla, salir desde el botón
      if (from.y < 0 || from.y > window.innerHeight) img = null;
    }
    if (!img) { var br = btn.getBoundingClientRect(); from = { x: br.left + br.width / 2, y: br.top + br.height / 2 }; size = 28; }
    var to = ic.getBoundingClientRect(), tx = to.left + to.width / 2, ty = to.top + to.height / 2;
    var g = document.createElement("div");
    g.className = "m-fly" + (img ? "" : " dot");
    g.style.width = g.style.height = size + "px";
    g.style.left = (from.x - size / 2) + "px"; g.style.top = (from.y - size / 2) + "px";
    var src = img && (img.currentSrc || img.src);
    if (src) { var im = new Image(); im.alt = ""; im.src = src; g.appendChild(im); }
    document.body.appendChild(g);
    var dx = tx - from.x, dy = ty - from.y, arc = Math.min(120, Math.abs(dy) * 0.35 + 40);
    var anim = g.animate([
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: "translate(" + dx * 0.5 + "px," + (dy * 0.5 - arc) + "px) scale(.6)", opacity: 1, offset: 0.55 },
      { transform: "translate(" + dx + "px," + dy + "px) scale(.14)", opacity: .35 }
    ], { duration: 780, easing: "cubic-bezier(.45,.05,.3,1)" });
    var finish = function () { if (g.parentNode) g.parentNode.removeChild(g); hit(); };
    anim.onfinish = finish; anim.oncancel = finish;
  }
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("#add-to-cart-btn");
    if (!btn || btn.disabled || reduced()) return;
    var before = cartText();
    setTimeout(function () { if (cartText() !== before) fly(btn); }, 0); // solo si el carrito realmente aumentó
  }, true);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
