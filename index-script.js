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
  var fresh = false;      // 検索し直した直後だけ、結果にアニメーションを付ける

  /* ---------- 小さな道具 ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function yen(n) { return "¥" + Math.round(n).toLocaleString("ja-JP"); }
  // 料金が未掲載（null）のサイトは、並び替えでは最後に回す
  function val(n) { return n === null || n === undefined ? Infinity : n; }
  function hasPrice(o) { return o.total !== null && o.total !== undefined; }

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

  /* ---------- 検索条件（いちど作って、選択だけ切り替える） ---------- */
  function buildControls() {
    $("seg-type").innerHTML = '<span class="seg-thumb" aria-hidden="true"></span>' + Object.keys(C.TYPES).map(function (id) {
      return '<button type="button" class="seg-btn" data-type="' + id + '">' + C.TYPES[id].label + "</button>";
    }).join("");
    $("seg-when").innerHTML = '<span class="seg-thumb" aria-hidden="true"></span>' + Object.keys(C.WHEN).map(function (id) {
      return '<button type="button" class="seg-btn" data-when="' + id + '">' + C.WHEN[id].label + "</button>";
    }).join("");
    $("region-chips").innerHTML = C.REGIONS.map(function (r) {
      return '<button type="button" class="chip-region" data-region="' + r.id + '">' + r.label + "</button>";
    }).join("");
  }

  function moveThumb(seg) {
    var active = seg.querySelector(".is-active");
    var thumb = seg.querySelector(".seg-thumb");
    if (!active || !thumb || !active.offsetWidth) return;
    thumb.style.width = active.offsetWidth + "px";
    thumb.style.transform = "translateX(" + active.offsetLeft + "px)";
  }
  function moveThumbs() { moveThumb($("seg-type")); moveThumb($("seg-when")); }

  // 日付の指定欄（翌日以降のときだけ表示）。今日〜60日先まで選べる
  function syncDateInput() {
    var wrap = $("date-pick"), input = $("date-input");
    var today = C.todayJST();
    wrap.hidden = state.when !== "later";
    input.min = today;
    input.max = C.addDays(today, C.MAX_AHEAD);
    input.value = state.date || "";
  }

  function syncControls() {
    function mark(selector, attr, current) {
      Array.prototype.forEach.call(document.querySelectorAll(selector), function (b) {
        var on = b.getAttribute(attr) === current;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
    }
    mark("#seg-type .seg-btn", "data-type", state.type);
    mark("#seg-when .seg-btn", "data-when", state.when);
    mark("#region-chips .chip-region", "data-region", state.region);
    syncDateInput();
    moveThumbs();
  }

  /* ---------- 検索の実行 ---------- */
  var searchSeq = 0;
  function runSearch() {
    var seq = ++searchSeq;
    syncControls();
    syncUrl();
    $("summary").textContent = "検索中…";
    $("notice").innerHTML = "";
    $("count").textContent = "";
    $("sort-tabs").innerHTML = "";
    $("results").className = "results";
    var sk = '<div class="offer skeleton"><div class="sk-col"><div class="sk sk-line"></div><div class="sk sk-line short"></div></div><div class="sk sk-price"></div></div>';
    $("results").innerHTML = sk + sk + sk;
    $("date-strip-wrap").hidden = true;
    C.search(state).then(function (r) {
      if (seq !== searchSeq) return; // 条件が変わっていたら古い結果は捨てる
      result = r;
      fresh = true;
      render();
      fresh = false;
    });
  }

  /* ---------- 結果の描画（絞り込み・並び替えは再検索不要） ---------- */
  function render() {
    if (!result) return;
    var r = result;
    var typeInfo = C.TYPES[state.type];

    // 種類（結果にあるカテゴリだけ。件数つき）
    var catIds = Object.keys(C.CATEGORIES).filter(function (id) {
      return C.CATEGORIES[id].type === state.type && r.offers.some(function (o) { return o.category === id; });
    });
    if (state.cat && catIds.indexOf(state.cat) === -1) state.cat = "";
    function countOf(id) {
      var seen = {};
      r.offers.forEach(function (o) {
        if (o.available && (!id || o.category === id)) seen[o.sourceId + "|" + o.serviceId] = true;
      });
      return Object.keys(seen).length;
    }
    $("cat-tags").innerHTML =
      '<button type="button" class="cat-item' + (state.cat ? "" : " is-active") + '" data-cat="" aria-pressed="' + !state.cat + '"><span class="cat-box" aria-hidden="true"></span><span class="cat-name">すべて</span><span class="cat-count">' + countOf("") + "</span></button>" +
      catIds.map(function (id) {
        var on = state.cat === id;
        return '<button type="button" class="cat-item' + (on ? " is-active" : "") + '" data-cat="' + id + '" aria-pressed="' + on + '"><span class="cat-box" aria-hidden="true"></span><span class="cat-name">' +
          C.CATEGORIES[id].label + '</span><span class="cat-count">' + countOf(id) + "</span></button>";
      }).join("");

    var pool = r.offers.filter(function (o) { return !state.cat || o.category === state.cat; });
    var availablePool = pool.filter(function (o) { return o.available; });

    // 日付ごとの最安値（翌日以降）
    var rows;
    if (state.when === "later") {
      var minByDate = {};
      var unpricedDate = {};
      availablePool.forEach(function (o) {
        if (!hasPrice(o)) { unpricedDate[o.date] = true; return; }
        if (minByDate[o.date] === undefined || o.total < minByDate[o.date]) minByDate[o.date] = o.total;
      });
      var cheapestDate = "";
      var best = Infinity, worst = 0;
      r.dates.forEach(function (d) {
        var v = minByDate[d];
        if (v === undefined) return;
        if (v < best) { best = v; cheapestDate = d; }
        if (v > worst) worst = v;
      });
      if (state.date && r.dates.indexOf(state.date) === -1) state.date = "";
      syncDateInput();
      $("date-strip").className = "date-strip" + (fresh ? " is-fresh" : "");
      $("date-strip").innerHTML = r.dates.map(function (d, i) {
        var v = minByDate[d];
        var off = v === undefined && !unpricedDate[d];
        var cls = "day" + (state.date === d ? " is-selected" : "") + (off ? " is-off" : "") + (d === cheapestDate ? " is-best" : "");
        var dow = C.weekday(d);
        var ratio = v === undefined ? 0.1 : (worst === best ? 0.55 : 0.28 + 0.72 * (v - best) / (worst - best));
        var label = (v === undefined ? (off ? "満席" : "—") : yen(v));
        var parts = d.split("-");
        return '<button type="button" class="' + cls + '" data-date="' + d + '"' + (off ? " disabled" : "") + ' style="--h:' + ratio.toFixed(3) + ";--i:" + i + '">' +
          (d === cheapestDate ? '<span class="day-badge">最安</span>' : "") +
          '<span class="day-price">' + label + "</span>" +
          '<span class="day-bar" aria-hidden="true"><i></i></span>' +
          '<span class="day-date">' + (+parts[1]) + "/" + (+parts[2]) + "</span>" +
          '<span class="day-dow' + (dow === 0 ? " sun" : dow === 6 ? " sat" : "") + '">' + "日月火水木金土".charAt(dow) + "</span></button>";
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

    // 並び替えタブ（それぞれの先頭の値を見せる）
    var priced = rows.filter(hasPrice);
    var minTotal = priced.length ? Math.min.apply(null, priced.map(function (o) { return o.total; })) : null;
    var minHourly = priced.length ? Math.min.apply(null, priced.map(function (o) { return o.hourly; })) : null;
    var firstDate = rows.length ? rows.map(function (o) { return o.date; }).sort()[0] : null;
    var tabs = [
      { id: "price", label: "合計が安い", value: minTotal === null ? "—" : yen(minTotal) },
      { id: "hourly", label: "1時間あたり", value: minHourly === null ? "—" : yen(minHourly) },
      { id: "date", label: "日付が早い", value: firstDate ? C.dateLabel(firstDate) : "—" }
    ];
    $("sort-tabs").innerHTML = tabs.map(function (t) {
      return '<button type="button" class="sort-tab' + (state.sort === t.id ? " is-active" : "") + '" data-sort="' + t.id + '" aria-pressed="' + (state.sort === t.id) + '">' +
        '<span class="st-label">' + t.label + '</span><span class="st-value">' + t.value + "</span></button>";
    }).join("");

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
    $("summary").innerHTML = '<span class="sum-main">' + regionLabel + "の" + typeInfo.label + '</span><span class="sum-sub">' + whenText + "</span>";
    $("count").innerHTML = rows.length ? "<strong>" + rows.length + "件</strong>のプランを比較中" +
      (state.when === "later" && !state.date ? "（各プランの最安日を表示）" : "") : "";

    // 通知
    $("notice").innerHTML = r.errors.map(function (e) {
      return '<div class="notice">' + esc(e.source.name) + "：" + esc(e.message) + "。ほかの事業者のみ表示しています。</div>";
    }).join("") + (r.notes || []).map(function (n) {
      return '<div class="notice notice-info">' + esc(n.source.name) + "：" + esc(n.message) + "</div>";
    }).join("");

    // カード
    rowsByKey = {};
    $("results").className = "results" + (fresh ? " is-fresh" : "");
    if (!rows.length) {
      $("results").innerHTML = '<div class="empty-message"><strong>条件に合う空きがありません</strong>' +
        (state.when === "today" ? "「翌日以降」や別の地域に切り替えてみてください。" : "別の地域や種類に切り替えてみてください。") + "</div>";
      return;
    }
    $("results").innerHTML = rows.map(function (o, i) {
      var key = o.sourceId + "|" + o.serviceId + "|" + o.date;
      rowsByKey[key] = o;
      var cat = C.CATEGORIES[o.category] || C.CATEGORIES.special;
      var isBest = rows.length > 1 && hasPrice(o) && o.total === minTotal && state.sort === "price" && i === 0;
      var dateText = C.dateLabel(o.date) + (state.when === "later" && !state.date ? "（最安日）" : "");
      var low = o.slotsLeft <= 2;
      var slots = '<span class="slots' + (low ? " low" : "") + '">' + (low ? "残りわずか" : "空きあり") + (o.estimated ? "（目安）" : "") + "</span>";
      var rating = o.rating ? '<span class="rating">★ ' + o.rating + (o.reviews ? "（" + o.reviews + "件）" : "") + "</span>" : "";
      var tags = (o.dummy ? '<span class="chip sample">サンプル</span>' : "") + (o.tags || []).map(function (t) {
        return '<span class="chip ' + (t.up ? "up" : "down") + '">' + esc(t.text) + "</span>";
      }).join("");
      var button = o.external
        ? '<a class="btn-reserve" href="' + esc(o.url) + '" target="_blank" rel="noopener">公式サイトで予約する</a>'
        : '<button type="button" class="btn-reserve" data-reserve="' + esc(key) + '">予約に進む</button>';
      var priceBlock = hasPrice(o)
        ? '<div class="price">' + yen(o.total) + '</div><div class="price-unit">' + o.hours + "時間の合計・1時間あたり " + yen(o.hourly) + "</div>"
        : '<div class="price price-none">料金は公式サイトで確認</div><div class="price-unit">' + o.hours + "時間・料金の記載なし</div>";
      var service = esc(o.serviceName || cat.label);
      return (
        '<article class="offer' + (isBest ? " is-best" : "") + '" style="--i:' + Math.min(i, 8) + '">' +
          (isBest ? '<span class="ribbon">最安値</span>' : "") +
          '<div class="offer-main">' +
            '<div class="offer-body">' +
              '<p class="offer-cat">' + cat.label + "</p>" +
              '<h3 class="offer-name">' + esc(o.providerName) + "</h3>" +
              '<p class="offer-service">' + service + "</p>" +
              '<p class="offer-area">' + esc(o.area) + "</p>" +
              (tags ? '<div class="chips">' + tags + "</div>" : "") +
            "</div>" +
          "</div>" +
          '<div class="offer-side">' +
            '<div class="offer-when">' + dateText + "</div>" +
            '<div class="offer-status">' + slots + rating + "</div>" +
            priceBlock +
            button +
          "</div>" +
        "</article>"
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
    var el = e.target.closest("[data-type],[data-when],[data-region],[data-cat],[data-date],[data-sort],[data-reserve],#btn-clear-date,#btn-copy");
    if (!el) return;
    if (el.hasAttribute("data-type")) { state.type = el.getAttribute("data-type"); state.cat = ""; state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-when")) { state.when = el.getAttribute("data-when"); state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-region")) { state.region = el.getAttribute("data-region"); state.date = ""; runSearch(); }
    else if (el.hasAttribute("data-cat")) { state.cat = el.getAttribute("data-cat"); syncUrl(); render(); }
    else if (el.hasAttribute("data-date")) { state.date = el.getAttribute("data-date"); syncUrl(); render(); }
    else if (el.hasAttribute("data-sort")) { state.sort = el.getAttribute("data-sort"); syncUrl(); render(); }
    else if (el.hasAttribute("data-reserve")) { reserve(el.getAttribute("data-reserve")); }
    else if (el.id === "btn-clear-date") { state.date = ""; syncUrl(); render(); }
    else if (el.id === "btn-copy") {
      var done = function () { var old = el.textContent; el.textContent = "コピーしました"; el.classList.add("is-done"); setTimeout(function () { el.textContent = old; el.classList.remove("is-done"); }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(window.location.href).then(done, done);
      else done();
    }
  });

  // 日付の指定：今日を選んだら「当日利用」に、ほかの日は「翌日以降」でその日を表示する
  $("date-input").addEventListener("change", function () {
    var value = this.value;
    var today = C.todayJST();
    if (!value) { state.date = ""; syncUrl(); if (result) render(); return; }
    if (!C.isDate(value) || value < today || value > C.addDays(today, C.MAX_AHEAD)) { syncDateInput(); return; }
    if (value === today) { state.when = "today"; state.date = ""; runSearch(); return; }
    state.date = value;
    if (result && result.dates.indexOf(value) > -1) { syncUrl(); render(); }
    else runSearch();
  });

  buildControls();
  runSearch();
  // フォントの読み込みや画面幅の変化で、選択マーカーの位置がずれないようにする
  window.addEventListener("resize", moveThumbs);
  window.addEventListener("load", moveThumbs);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveThumbs);
  requestAnimationFrame(function () { document.documentElement.classList.add("is-ready"); });
})();
