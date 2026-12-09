/* links-script.js — 32通りのリンクを作って一覧表示する */
(function () {
  "use strict";
  var C = window.Compare;

  // このページと同じ場所の index.html を基準にする（GitHub Pages でも、ローカルでも正しいURLになる）
  var base = new URL("./", window.location.href).href;

  var entries = [];
  var no = 0;
  Object.keys(C.TYPES).forEach(function (type) {
    Object.keys(C.WHEN).forEach(function (when) {
      C.REGIONS.forEach(function (region) {
        no++;
        entries.push({
          no: no, type: type, when: when, region: region.id,
          label: C.TYPES[type].label + "／" + C.WHEN[when].label + "／" + region.label,
          group: C.TYPES[type].emoji + " " + C.TYPES[type].label + " × " + C.WHEN[when].label,
          url: C.buildUrl({ type: type, when: when, region: region.id }, base)
        });
      });
    });
  });

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // グループごとに表示
  var groups = {};
  var order = [];
  entries.forEach(function (e) {
    if (!groups[e.group]) { groups[e.group] = []; order.push(e.group); }
    groups[e.group].push(e);
  });
  document.getElementById("links-root").innerHTML = order.map(function (g) {
    return '<section class="links-group"><h2>' + esc(g) + "（8地域）</h2>" +
      groups[g].map(function (e) {
        return '<div class="link-row"><div class="link-row-top">' +
          '<span><span class="link-no">' + (e.no < 10 ? "0" : "") + e.no + '</span><span class="link-name">' + esc(e.label.split("／").pop()) + "</span></span>" +
          '<span class="link-actions"><a href="' + esc(e.url) + '" target="_blank" rel="noopener">開く</a>' +
          '<button type="button" data-copy="' + esc(e.url) + '">コピー</button></span></div>' +
          '<span class="link-url">' + esc(e.url) + "</span></div>";
      }).join("") + "</section>";
  }).join("");

  document.getElementById("pattern").textContent = base + "index.html?type=◯◯&when=◯◯&region=◯◯";

  // 連携中のサイト一覧（providers.js の SOURCES から作る）
  var KIND = { json: "公開JSONを取得", spec: "料金式を反映", dummy: "サンプル" };
  var regionName = {};
  C.REGIONS.forEach(function (r) { regionName[r.id] = r.label; });
  document.getElementById("sources-root").innerHTML =
    '<table class="param-table"><thead><tr><th>サイト</th><th>連携方法</th><th>地域</th><th>状態</th></tr></thead><tbody>' +
    C.SOURCES.filter(function (s) { return s.type === "housework" && !s.sample; }).map(function (s) {
      var link = s.url || s.base;
      var status = s.enabled === false ? "対象外：" + esc(s.disabledReason || "") : (s.tentative ? "地域は仮置き" : "連携中");
      return "<tr><td>" + (link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(s.name) + "</a>" : esc(s.name)) + "</td>" +
        "<td>" + esc(KIND[s.kind] || s.kind) + "</td>" +
        "<td>" + s.regions.map(function (id) { return esc(regionName[id]); }).join("・") + "</td>" +
        "<td>" + status + "</td></tr>";
    }).join("") + "</tbody></table>";

  function copy(text, btn, doneText) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = doneText || "コピーしました";
      btn.classList.add("is-done");
      setTimeout(function () { btn.textContent = old; btn.classList.remove("is-done"); }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch (e) { /* noop */ }
      document.body.removeChild(ta); done();
    }
  }

  function csv() {
    var lines = ["No,ジャンル,利用日,地域,type,when,region,URL"];
    entries.forEach(function (e) {
      var parts = e.label.split("／");
      lines.push([e.no, parts[0], parts[1], parts[2], e.type, e.when, e.region, e.url].join(","));
    });
    return lines.join("\r\n");
  }

  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest("button");
    if (!btn) return;
    if (btn.hasAttribute("data-copy")) copy(btn.getAttribute("data-copy"), btn);
    else if (btn.id === "btn-copy-csv") copy(csv(), btn, "32件コピーしました");
    else if (btn.id === "btn-download-csv") {
      var blob = new Blob(["﻿" + csv()], { type: "text/csv;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "support-hikaku-links.csv";
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }
  });
})();
