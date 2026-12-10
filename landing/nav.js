(function () {
  "use strict";
  var header = document.getElementById("site-header");
  var trigger = document.getElementById("menu-trigger");
  var menu = document.getElementById("mobile-menu");
  var closeBtn = document.getElementById("menu-close");
  var main = document.getElementById("main");
  var footer = document.getElementById("site-footer");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  var ids = ["apercu", "foyer", "libre"];
  var spyLinks = document.querySelectorAll("[data-spy]");
  var ticking = false;

  function update() {
    ticking = false;
    var y = window.scrollY || 0;
    header.dataset.dock = y > 64 ? "true" : "false";
    var line = window.innerHeight * 0.35, active = null;
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el && el.getBoundingClientRect().top <= line) active = id;
    });
    var lastSection = document.getElementById(ids[ids.length - 1]);
    if (lastSection && lastSection.getBoundingClientRect().bottom < line) active = null;
    spyLinks.forEach(function (a) {
      var on = a.dataset.spy === active;
      a.classList.toggle("is-active", on);
      if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current");
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  update();

  var lastFocus = null, closing = false;
  function focusables() {
    return Array.prototype.filter.call(menu.querySelectorAll("a[href], button"), function (e) { return !e.disabled; });
  }
  function setBackground(inert) {
    [main, footer, header].forEach(function (el) {
      if (!el) return;
      if (inert) el.setAttribute("inert", ""); else el.removeAttribute("inert");
    });
  }
  function origin() {
    var r = trigger.getBoundingClientRect();
    menu.style.setProperty("--mx", (r.left + r.width / 2) + "px");
    menu.style.setProperty("--my", (r.top + r.height / 2) + "px");
  }
  function openMenu() {
    if (closing || !menu.hidden) return;
    origin();
    lastFocus = document.activeElement;
    menu.inert = false;
    menu.hidden = false;
    void menu.offsetWidth;
    menu.classList.add("is-open");
    trigger.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("menu-lock");
    setBackground(true);
    closeBtn.focus();
  }
  function finishClose() {
    menu.hidden = true;
    closing = false;
    menu.classList.remove("is-open");
  }
  function closeMenu(restore) {
    if (menu.hidden || closing) return;
    closing = true;
    origin();
    menu.classList.remove("is-open");
    menu.inert = true;
    trigger.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("menu-lock");
    setBackground(false);
    if (restore !== false) (lastFocus && lastFocus.focus ? lastFocus : trigger).focus();
    if (reduce.matches) finishClose();
    else setTimeout(finishClose, 460);
  }
  trigger.addEventListener("click", openMenu);
  closeBtn.addEventListener("click", function () { closeMenu(true); });
  menu.addEventListener("click", function (e) {
    if (e.target.closest("a")) closeMenu(false);
  });
  document.addEventListener("keydown", function (e) {
    if (menu.hidden || closing) return;
    if (e.key === "Escape") { e.preventDefault(); closeMenu(true); return; }
    if (e.key !== "Tab") return;
    var f = focusables();
    if (!f.length) return;
    var first = f[0], lastEl = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    else if (!menu.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  });
  window.matchMedia("(min-width: 720px)").addEventListener("change", function (e) {
    if (e.matches && !menu.hidden) {
      closing = false;
      closeMenu(false);
      finishClose();
    }
  });

  if (footer && "IntersectionObserver" in window && !reduce.matches) {
    footer.classList.add("will-enter");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { footer.classList.add("is-in"); io.disconnect(); }
      });
    }, { threshold: 0.25 });
    io.observe(footer);
  }
})();
