/* Legacy Runtime — manual site behaviour
   Two jobs: off-canvas sidebar on narrow screens, and a client-side
   search over the prebuilt index (assets/search-index.js).
   No dependencies; degrades to a plain readable page without JS. */

(function () {
  "use strict";

  document.documentElement.className += " js";

  /* ---------- mobile navigation ---------- */

  var body = document.body;
  var toggle = document.querySelector(".nav-toggle");
  var sidebar = document.querySelector(".sidebar");

  function setNav(open) {
    if (open) body.classList.add("nav-open");
    else body.classList.remove("nav-open");
    if (toggle) toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  if (toggle) {
    toggle.addEventListener("click", function () {
      setNav(!body.classList.contains("nav-open"));
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") setNav(false);
    });
    if (sidebar) {
      sidebar.addEventListener("click", function (e) {
        if (e.target.tagName === "A") setNav(false);
      });
    }
  }

  /* ---------- search ---------- */

  var input = document.getElementById("search-input");
  var results = document.getElementById("search-results");
  var index = window.LR_SEARCH || [];
  var timer = null;
  var items = [];
  var sel = -1;

  if (!input || !results || index.length === 0) return;

  function escapeHtml(s) {
    return s.replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function snippet(body, q) {
    var i = body.toLowerCase().indexOf(q);
    if (i < 0) return "";
    var start = Math.max(0, i - 45);
    var end = Math.min(body.length, i + q.length + 75);
    var text = (start > 0 ? "…" : "") + body.slice(start, end) +
               (end < body.length ? "…" : "");
    var out = "";
    var lower = text.toLowerCase();
    var pos = 0;
    var at;
    while ((at = lower.indexOf(q, pos)) !== -1) {
      out += escapeHtml(text.slice(pos, at)) + "<mark>" +
             escapeHtml(text.slice(at, at + q.length)) + "</mark>";
      pos = at + q.length;
    }
    out += escapeHtml(text.slice(pos));
    return out;
  }

  function search(q) {
    var hits = [];
    for (var n = 0; n < index.length; n++) {
      var p = index[n];
      var t = p.t.toLowerCase();
      var h = p.h.join("\n").toLowerCase();
      var b = p.b.toLowerCase();
      var score = 0;
      if (t.indexOf(q) !== -1) score += 6;
      if (h.indexOf(q) !== -1) score += 3;
      if (b.indexOf(q) !== -1) score += 1;
      if (score > 0) hits.push({ p: p, score: score });
    }
    hits.sort(function (a, b) {
      return b.score - a.score;
    });
    return hits.slice(0, 12);
  }

  function render(q) {
    results.innerHTML = "";
    items = [];
    sel = -1;
    if (!q) return;

    var hits = search(q);
    if (hits.length === 0) {
      results.innerHTML = '<div class="res-count">no pages match “' +
        escapeHtml(q) + '”</div>';
      return;
    }

    var count = document.createElement("div");
    count.className = "res-count";
    var suffix = hits.length === 12 ? " (showing first 12)" : "";
    count.textContent = hits.length + (hits.length === 1 ? " page matches" :
      " pages match") + suffix;
    results.appendChild(count);

    hits.forEach(function (hit) {
      var a = document.createElement("a");
      a.className = "res-item";
      a.href = hit.p.u;
      a.innerHTML = '<span class="res-t">' + escapeHtml(hit.p.t) +
        "</span><span class=\"res-s\">" + snippet(hit.p.b, q) + "</span>";
      results.appendChild(a);
      items.push(a);
    });
  }

  function move(delta) {
    if (items.length === 0) return;
    if (sel >= 0) items[sel].classList.remove("sel");
    sel = (sel + delta + items.length) % items.length;
    items[sel].classList.add("sel");
    items[sel].scrollIntoView({ block: "nearest" });
  }

  input.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      render(input.value.trim().toLowerCase());
    }, 110);
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
    else if (e.key === "Enter") {
      if (sel >= 0) { e.preventDefault(); items[sel].click(); }
      else if (items.length > 0) { e.preventDefault(); items[0].click(); }
    } else if (e.key === "Escape") {
      input.value = "";
      render("");
    }
  });
})();
