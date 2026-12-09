/* ==========================================================================
   index-script.js — 比較画面
   URL の ?type=&when=&region= を読んで、開いた時点で検索を完了させる
   例) index.html?type=housework&when=today&region=kanto
   ========================================================================== */
(function () {
  "use strict";
  var C = window.Compare;

  /* ---------- 状態（URLと同期） ---------- */
  var params = new URLSearchParams(window.location.search);
  var base = C.normalizeParams({ type: params.get("type"), when: params.get("when"), region: params.get("region") });
  var state = {
    type: base.type,
    when: base.when,
    region: base.region,
    date: C.isDate(params.get("date")) ? params.get("date") : "",
    cat: params.get("cat") || "",
    sort: ["price", "hourly", "date"].indexOf(params.get("sort")) > -1 ? params.get("sort") : "price"
  };
  var result = null;      // 最後の検索結果
  var rowsByKey = {};     // 予約ボタン用

  /* ---------- 小さな道具 ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function yen(n) { return "¥" + Math.round(n).toLocaleString("ja-JP"); }
  // 料金が未掲載（total が null）のサイトは、並び替えでは最後に回す
  function val(n) { return n === null || n === undefined ? Infinity : n; }

  function syncUrl() {
    var q = new URLSearchParams();
    q.set("type", state.type);
    q.set("when", state.when);
    q.set("region", state.region);
    if (state.when === "later" && state.date) q.set("date", state.date);
    if (state.cat) q.set("cat", state.cat);
    if (state.sort !== "price") q.set("sort", state.sort);
    try { history.replaceState(null, "", window.location.pathname + "?" + q.toString()); } catch (e) { /* file:// など */ }
  }

  /* ---------- 検索条件の表示 ---------- */
  function renderControls() {
    $("seg-type").innerHTML = Object.keys(C.TYPES).map(function (id) {
      return '<button type="button" class="seg-btn' + (state.type === id ? " is-active" : "") + '" data-type="' + id + '" aria-pressed="' + (state.type === id) + '">' +
        C.TYPES[id].emoji + " " + C.TYPES[id].label + "</button>";
    }).join("");
    $("seg-when").innerHTML = Object.keys(C.WHEN).map(function (id) {
      return '<button type="button" class="seg-btn' + (state.when === id ? " is-active" : "") + '" data-when="' + id + '" aria-pressed="' + (state.when === id) + '">' +
        C.WHEN[id].label + "</button>";
    }).join("");
    $("region-chips").innerHTML = C.REGIONS.map(function (r) {
      return '<button type="button" class="tag' + (state.region === r.id ? " active" : "") + '" data-region="' + r.id + '" aria-pressed="' + (state.region === r.id) + '">' + r.label + "</button>";
    }).join("");
    var active = document.querySelector("#region-chips .active");
    if (active && active.scrollIntoView) {
      try { active.scrollIntoView({ block: "nearest", inline: "center" }); } catch (e) { /* noop */ }
    }
  }

  /* ---------- 検索の実行 ---------- */
  var searchSeq = 0;
  function runSearch() {
    var seq = ++searchSeq;
    renderControls();
    syncUrl();
    $("summary").textContent = "検索中…";
    $("notice").innerHTML = "";
    $("count").textContent = "—";
    $("results").innerHTML =
      '<div class="card skeleton"><div class="sk sk-bar"></div><div class="sk sk-line"></div><div class="sk sk-line short"></div></div>' +
      '<div class="card skeleton"><div class="sk sk-bar"></div><div class="sk sk-line"></div><div class="sk sk-line short"></div></div>';
    $("date-strip-wrap").hidden = true;
    C.search(state).then(function (r) {
      if (seq !== searchSeq) return; // 条件が変わっていたら古い結果は捨てる
      result = r;
      render();
    });
  }

  /* ---------- 結果の描画（絞り込み・並び替えは再検索不要） ---------- */
  function render() {
    if (!result) return;
    var r = result;
    var typeInfo = C.TYPES[state.type];

    // 種類チップ（結果にあるカテゴリだけ）
    var catIds = Object.keys(C.CATEGORIES).filter(function (id) {
      return C.CATEGORIES[id].type === state.type && r.offers.some(function (o) { return o.category === id; });
    });
    if (state.cat && catIds.indexOf(state.cat) === -1) state.cat = "";
    $("cat-tags").innerHTML =
      '<button type="button" class="tag' + (state.cat ? "" : " active") + '" data-cat="">すべて</button>' +
      catIds.map(function (id) {
        return '<button type="button" class="tag' + (state.cat === id ? " active" : "") + '" data-cat="' + id + '">' +
          C.CATEGORIES[id].emoji + " " + C.CATEGORIES[id].label + "</button>";
      }).join("");

    var pool = r.offers.filter(function (o) { return !state.cat || o.category === state.cat; });
    var availablePool = pool.filter(function (o) { return o.available; });

    // 日付ストリップ（翌日以降）
    var rows;
    var cheapestDate = "";
    if (state.when === "later") {
      var minByDate = {};
      var unpricedDate = {};
      availablePool.forEach(function (o) {
        if (o.total === null || o.total === undefined) { unpricedDate[o.date] = true; return; }
        if (minByDate[o.date] === undefined || o.total < minByDate[o.date]) minByDate[o.date] = o.total;
      });
      var best = Infinity;
      r.dates.forEach(function (d) {
        if (minByDate[d] !== undefined && minByDate[d] < best) { best = minByDate[d]; cheapestDate = d; }
      });
      if (state.date && r.dates.indexOf(state.date) === -1) state.date = "";
      $("date-strip").innerHTML = r.dates.map(function (d) {
        var v = minByDate[d];
        var off = v === undefined && !unpricedDate[d];
        var cls = "strip-day" + (state.date === d ? " is-selected" : "") + (off ? " is-off" : "") + (d === cheapestDate ? " is-best" : "");
        var dow = C.weekday(d);
        return '<button type="button" class="' + cls + '" data-date="' + d + '"' + (off ? " disabled" : "") + ">" +
          '<span class="sd-dow' + (dow === 0 ? " sun" : dow === 6 ? " sat" : "") + '">' + C.dateLabel(d).replace(/（.*/, "") + "（" + "日月火水木金土".charAt(dow) + "）</span>" +
          '<span class="sd-price">' + (v === undefined ? (off ? "満席" : "料金未掲載") : yen(v)) + "</span>" +
          (d === cheapestDate ? '<span class="sd-badge">最安</span>' : "") + "</button>";
      }).join("");
      $("date-strip-wrap").hidden = false;
      $("btn-clear-date").hidden = !state.date;

      if (state.date) {
        rows = availablePool.filter(function (o) { return o.date === state.date; });
      } else {
        // 事業者×サービスごとに、いちばん安い日を1件ずつ
        var bestBy = {};
        availablePool.forEach(function (o) {
          var key = o.sourceId + "|" + o.serviceId;
          var cur = bestBy[key];
          if (!cur || val(o.total) < val(cur.total) || (val(o.total) === val(cur.total) && o.date < cur.date)) bestBy[key] = o;
        });
        rows = Object.keys(bestBy).map(function (k) { return bestBy[k]; });
      }
    } else {
      $("date-strip-wrap").hidden = true;
      rows = availablePool.slice();
    }

    // 並び替え
    rows.sort(function (a, b) {
      var ta = val(a.total), tb = val(b.total);
      var cmpTotal = ta === tb ? 0 : ta < tb ? -1 : 1;
      if (state.sort === "hourly") {
        var ha = val(a.hourly), hb = val(b.hourly);
        return ha === hb ? cmpTotal : ha < hb ? -1 : 1;
      }
      if (state.sort === "date") return a.date < b.date ? -1 : a.date > b.date ? 1 : cmpTotal;
      return cmpTotal || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    });

    // 見出し
    var whenText = state.when === "today" ? "当日利用（" + C.dateLabel(r.today) + "）" :
      "翌日以降" + (state.date ? "（" + C.dateLabel(state.date) + "）" : "（" + C.dateLabel(r.dates[0]) + "〜" + C.dateLabel(r.dates[r.dates.length - 1]) + "）");
    var regionLabel = C.REGIONS.filter(function (x) { return x.id === state.region; })[0].label;
    $("summary").innerHTML = typeInfo.emoji + " <strong>" + typeInfo.label + "</strong>・" + whenText + "・📍<strong>" + regionLabel + "</strong>";
    var priced = rows.filter(function (o) { return o.total !== null && o.total !== undefined; });
    $("count").textContent = rows.length + "件" + (priced.length ? "（最安 " + yen(Math.min.apply(null, priced.map(function (o) { return o.total; }))) + "〜）" : "");

    // 通知
    $("notice").innerHTML = r.errors.map(function (e) {
      return '<div class="notice">' + esc(e.source.name) + "：" + esc(e.message) + "。ほかの事業者のみ表示しています。</div>";
    }).join("") + (r.notes || []).map(function (n) {
      return '<div class="notice notice-info">' + esc(n.source.name) + "：" + esc(n.message) + "</div>";
    }).join("");

    // カード
    rowsByKey = {};
    if (!rows.length) {
      $("results").innerHTML = '<div class="empty-message">条件に合う空きがありません。<br>' +
        (state.when === "today" ? "「翌日以降」や別の地域もお試しください。" : "別の地域や種類もお試しください。") + "</div>";
      return;
    }
    var minTotal = rows.reduce(function (m, o) { return Math.min(m, val(o.total)); }, Infinity);
    $("results").innerHTML = rows.map(function (o, i) {
      var key = o.sourceId + "|" + o.serviceId + "|" + o.date;
      rowsByKey[key] = o;
      var cat = C.CATEGORIES[o.category] || C.CATEGORIES.special;
      var isBest = rows.length > 1 && minTotal !== Infinity && o.total === minTotal && state.sort === "price" && i === 0;
      var dateText = C.dateLabel(o.date) + (state.when === "later" && !state.date ? "（最安日）" : "");
      var slots = o.slotsLeft <= 2 ? '<span class="slots low">残りわずか</span>' : '<span class="slots">空きあり</span>';
      if (o.estimated) slots = slots.replace("</span>", "（目安）</span>");
      var rating = o.rating ? " ★ " + o.rating + (o.reviews ? "（" + o.reviews + "件の口コミ）" : "") : "";
      var tags = (o.dummy ? '<span class="chip sample">サンプル</span>' : "") + (o.tags || []).map(function (t) { return '<span class="chip ' + (t.up ? "up" : "down") + '">' + esc(t.text) + "</span>"; }).join("");
      var button = o.external
        ? '<a class="btn-reserve btn-link" href="' + esc(o.url) + '" target="_blank" rel="noopener">公式サイトで予約する <span aria-hidden="true">↗</span></a>'
        : '<button type="button" class="btn-reserve" data-reserve="' + esc(key) + '">このプランを予約する</button>';
      return (
        '<div class="card">' +
          '<div class="card-header" style="background-color:' + cat.color + ';">' + cat.emoji + " " + cat.label +
            (isBest ? '<span class="badge-best">最安</span>' : "") + "</div>" +
          '<div class="card-body">' +
            '<div class="card-title">' + esc(o.providerName) + (o.serviceName && o.serviceName !== cat.label ? "<small>" + esc(o.serviceName) + "</small>" : "") + "</div>" +
            '<div class="card-info">📍 ' + esc(o.area) + "<br>📅 " + dateText + "・" + o.hours + "時間 " + slots + (rating ? "<br>" + rating : "") + "</div>" +
            (tags ? '<div class="chips">' + tags + "</div>" : "") +
            (o.total === null || o.total === undefined
              ? '<div class="card-price card-price-none">料金は公式サイトで確認<small> / ' + o.hours + "時間</small></div>"
              : '<div class="card-price">' + yen(o.total) + '<small> / ' + o.hours + "時間（1時間あたり " + yen(o.hourly) + "）</small></div>") +
            button +
          "</div>" +
        "</div>"
      );
    }).join("");
  }

  /* ---------- 予約（ダミー事業者：この端末に保存して確認ページへ） ---------- */
  function reserve(key) {
    var o = rowsByKey[key];
    if (!o) return;
    var data = {
      id: "#" + Math.floor(10000 + Math.random() * 90000),
      name: o.providerName + (o.serviceName ? "（" + o.serviceName + "）" : ""),
      price: o.total,
      hours: o.hours,
      date: C.dateLabel(o.date)
    };
    try { localStorage.setItem("currentReservation", JSON.stringify(data)); } catch (e) { /* noop */ }
    window.location.href = "confirm.html";
  }

  /* ---------- イベント ---------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-type],[data-when],[data-region],[data-cat],[data-date],[data-reserve],#btn-clear-date,#btn-copy");
    if (!el) return;
    if (el.hasAttribute("data-type")) { state.type = el.getAttribute("data-type"); state.cat = ""; state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-when")) { state.when = el.getAttribute("data-when"); state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-region")) { state.region = el.getAttribute("data-region"); state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-cat")) { state.cat = el.getAttribute("data-cat"); syncUrl(); render(); }
    else if (el.hasAttribute("data-date")) { state.date = el.getAttribute("data-date"); syncUrl(); render(); }
    else if (el.hasAttribute("data-reserve")) { reserve(el.getAttribute("data-reserve")); }
    else if (el.id === "btn-clear-date") { state.date = ""; syncUrl(); render(); }
    else if (el.id === "btn-copy") {
      var done = function () { var old = el.textContent; el.textContent = "コピーしました"; setTimeout(function () { el.textContent = old; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(window.location.href).then(done);
      else done();
    }
  });
  $("sort").value = state.sort;
  $("sort").addEventListener("change", function () { state.sort = $("sort").value; syncUrl(); render(); });

  runSearch();
})();
