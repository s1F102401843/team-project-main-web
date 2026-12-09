/* ==========================================================================
   providers.js — 比較サイトのデータ層
   ・LINE の分岐と同じ 3条件（type / when / region）で検索する
   ・Kiyora は公開JSON（api/v1/offers.json）から取得する
   ・他の事業者は、いまはダミー。できあがったクラスの他サイトに順次置き換える
   ========================================================================== */
(function (global) {
  "use strict";

  /* ------------------------------------------------------------------
   * 条件の定義（URL パラメータの値 = LINE のリンクで使う値）
   * ---------------------------------------------------------------- */
  var TYPES = {
    housework: { label: "家事", emoji: "🏠" },
    care: { label: "育児・介護", emoji: "🧸" }
  };

  var WHEN = {
    today: { label: "当日利用" },
    later: { label: "翌日以降" }
  };

  // 沖縄を除く、九州〜北海道の8地域
  var REGIONS = [
    { id: "hokkaido", label: "北海道" },
    { id: "tohoku", label: "東北" },
    { id: "kanto", label: "関東" },
    { id: "chubu", label: "中部" },
    { id: "kinki", label: "近畿" },
    { id: "chugoku", label: "中国" },
    { id: "shikoku", label: "四国" },
    { id: "kyushu", label: "九州" }
  ];

  // カテゴリ（Kiyora の標準カテゴリ cleaning / cooking / laundry / organizing / special に合わせる）
  var CATEGORIES = {
    cleaning: { type: "housework", label: "おそうじ", emoji: "✨", color: "#C8E6C9" },
    cooking: { type: "housework", label: "お料理", emoji: "🍳", color: "#FFE0B2" },
    laundry: { type: "housework", label: "お洗濯", emoji: "👕", color: "#B3E5FC" },
    organizing: { type: "housework", label: "整理収納", emoji: "📦", color: "#D1C4E9" },
    special: { type: "housework", label: "スペシャル", emoji: "🌟", color: "#F8BBD0" },
    childcare: { type: "care", label: "一時保育", emoji: "🧸", color: "#FFE082" },
    sickchild: { type: "care", label: "病児保育", emoji: "🚑", color: "#81D4FA" },
    nursing: { type: "care", label: "訪問看護・介護", emoji: "🩺", color: "#F8BBD0" }
  };

  // 「翌日以降」で比べる日数（明日から何日ぶんか）
  var WINDOW_DAYS = 14;

  // 比較サイトから予約へ送るときに付ける ref（Kiyora の予約ページに「◯◯から来ました」と出る）
  var REF = "support-hikaku";

  /* ------------------------------------------------------------------
   * 日付ユーティリティ（"YYYY-MM-DD" 文字列だけで計算。日本時間）
   * ---------------------------------------------------------------- */
  var WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parseDate(s) { var p = s.split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function formatDate(ms) {
    var d = new Date(ms);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }
  function addDays(s, n) { return formatDate(parseDate(s) + n * 86400000); }
  function weekday(s) { return new Date(parseDate(s)).getUTCDay(); }
  function isDate(s) {
    return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && formatDate(parseDate(s)) === s;
  }
  function todayJST() {
    try { return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }); }
    catch (e) { return formatDate(Date.now() + 9 * 3600000); }
  }
  function dateLabel(s) {
    var p = s.split("-");
    return +p[1] + "/" + +p[2] + "（" + WEEKDAYS[weekday(s)] + "）";
  }
  function range(from, n) {
    var list = [];
    for (var i = 0; i < n; i++) list.push(addDays(from, i));
    return list;
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
    return h >>> 0;
  }
  function regionLabels(ids) {
    return REGIONS.filter(function (r) { return ids.indexOf(r.id) > -1; }).map(function (r) { return r.label; }).join("・");
  }

  /* ------------------------------------------------------------------
   * 事業者（データの取得元）
   *   kind: "json"  … 公開JSONを fetch して取得（Kiyora のように「同じ形式」で公開しているサイト）
   *   kind: "dummy" … このファイルの中で作るダミーデータ
   *   regions       … その事業者が対応している地域（比較サイト側で管理）
   * ---------------------------------------------------------------- */
  var SOURCES = [];

  /* ---- Kiyora（本物のJSONを取得） ---- */
  var KIYORA_REGIONS = ["tohoku", "kanto", "chubu", "kinki", "chugoku", "kyushu"];
  SOURCES.push({
    id: "kiyora",
    kind: "json",
    type: "housework",
    name: "Kiyora 家事サポート",
    base: "https://s1f102401843.github.io/kiyora-housework",
    offersPath: "/api/v1/offers.json",
    regions: KIYORA_REGIONS,
    area: "対応：" + regionLabels(KIYORA_REGIONS) + "（比較サイト側の仮設定）"
  });

  /* ---- 家事のダミー事業者 ---- */
  var HOUSE_DUMMIES = [
    {
      id: "sample-a", name: "サンプル家事A", regions: ["hokkaido", "tohoku", "kanto", "kinki"],
      weekendRate: 0.2, fee: 500, sameDay: "often",
      services: [
        { id: "cleaning", category: "cleaning", name: "おそうじ", hourly: 3600, hours: 2 },
        { id: "cooking", category: "cooking", name: "作り置き料理", hourly: 3500, hours: 3 },
        { id: "laundry", category: "laundry", name: "洗濯・アイロン", hourly: 2800, hours: 2 }
      ]
    },
    {
      id: "sample-b", name: "サンプル家事B", regions: ["chubu", "kanto", "chugoku", "shikoku", "kyushu"],
      weekendRate: 0, fee: 1200, sameDay: "sometimes",
      services: [
        { id: "cleaning", category: "cleaning", name: "おそうじ", hourly: 2980, hours: 2 },
        { id: "organizing", category: "organizing", name: "整理収納", hourly: 3900, hours: 3 }
      ]
    },
    {
      id: "sample-c", name: "サンプル家事C", regions: ["hokkaido", "tohoku", "shikoku", "kyushu"],
      weekendRate: 0.1, fee: 0, sameDay: "often",
      services: [
        { id: "cleaning", category: "cleaning", name: "おそうじ", hourly: 3300, hours: 2 },
        { id: "cooking", category: "cooking", name: "作り置き料理", hourly: 3200, hours: 3 },
        { id: "special", category: "special", name: "大掃除パック", hourly: 4500, hours: 4 }
      ]
    }
  ];
  HOUSE_DUMMIES.forEach(function (d) {
    SOURCES.push({
      id: d.id, kind: "dummy", type: "housework", name: d.name, regions: d.regions,
      weekendRate: d.weekendRate, fee: d.fee, sameDay: d.sameDay, services: d.services,
      area: "対応：" + regionLabels(d.regions) + "（ダミー）", rating: null
    });
  });

  /* ---- 育児・介護のダミー事業者（地域ごとに3種類） ----
     [id, 名前, カテゴリ, 地域, 1時間の料金, 標準時間, 所在地・営業時間, 評価, 口コミ数, 当日の空きやすさ] */
  var CARE_ROWS = [
    // 関東（もとのサンプルのカードを活かしています）
    ["smile-kids", "すまいるキッズ保育園（一時預かり）", "childcare", "kanto", 1200, 3, "東京都板橋区 / 営業時間 8:30〜17:00", 4.8, 12, "often"],
    ["angel-support", "エンゼルサポート（病児対応）", "sickchild", "kanto", 2000, 4, "東京都板橋区 / 当日予約OK", 4.9, 28, "always"],
    ["aoba-care", "あおば訪問ケア", "nursing", "kanto", 2800, 1, "埼玉県さいたま市 / 9:00〜18:00", 4.6, 19, "sometimes"],
    // 北海道
    ["hidamari-room", "ひだまり一時保育ルーム", "childcare", "hokkaido", 1050, 3, "北海道札幌市 / 営業時間 8:00〜17:30", 4.7, 9, "often"],
    ["hokkai-sick", "ほっかい病児ケア", "sickchild", "hokkaido", 2200, 4, "北海道札幌市 / 当日予約OK", 4.8, 15, "always"],
    ["ezo-nurse", "えぞ訪問看護ステーション", "nursing", "hokkaido", 3100, 1, "北海道札幌市 / 9:00〜18:00", 4.5, 11, "sometimes"],
    // 東北
    ["aozora-azukari", "あおぞら一時預かり", "childcare", "tohoku", 1000, 3, "宮城県仙台市 / 営業時間 8:30〜17:00", 4.6, 14, "often"],
    ["michinoku-sick", "みちのく病児サポート", "sickchild", "tohoku", 2000, 4, "宮城県仙台市 / 当日予約OK", 4.7, 21, "always"],
    ["mori-kaigo", "杜の都訪問介護", "nursing", "tohoku", 2700, 1, "宮城県仙台市 / 8:30〜17:30", 4.4, 8, "sometimes"],
    // 中部
    ["nagoya-kids", "なごやキッズステーション", "childcare", "chubu", 1250, 3, "愛知県名古屋市 / 営業時間 8:00〜18:00", 4.8, 26, "often"],
    ["chubu-sick", "ちゅうぶ病児ルーム", "sickchild", "chubu", 2100, 4, "愛知県名古屋市 / 当日予約OK", 4.7, 17, "always"],
    ["sakura-kaigo", "さくら訪問介護", "nursing", "chubu", 2900, 1, "愛知県名古屋市 / 9:00〜18:00", 4.6, 13, "sometimes"],
    // 近畿
    ["naniwa-kids", "なにわキッズ一時保育", "childcare", "kinki", 1150, 3, "大阪府大阪市 / 営業時間 8:00〜18:00", 4.7, 31, "often"],
    ["kansai-sick", "かんさい病児ケア", "sickchild", "kinki", 2300, 4, "大阪府大阪市 / 当日予約OK", 4.9, 24, "always"],
    ["miyako-nurse", "みやこ訪問看護", "nursing", "kinki", 3000, 1, "京都府京都市 / 9:00〜18:00", 4.6, 16, "sometimes"],
    // 中国
    ["hiroshimakko", "ひろしまっこ園", "childcare", "chugoku", 1050, 3, "広島県広島市 / 営業時間 8:30〜17:00", 4.5, 10, "often"],
    ["momiji-sick", "もみじ病児サポート", "sickchild", "chugoku", 1900, 4, "広島県広島市 / 当日予約OK", 4.7, 12, "always"],
    ["setouchi-kaigo", "せとうち訪問介護", "nursing", "chugoku", 2600, 1, "岡山県岡山市 / 9:00〜17:30", 4.5, 9, "sometimes"],
    // 四国
    ["sanuki-mori", "さぬきの森保育", "childcare", "shikoku", 980, 3, "香川県高松市 / 営業時間 8:30〜17:00", 4.6, 7, "often"],
    ["iyo-sick", "いよ病児ルーム", "sickchild", "shikoku", 1800, 4, "愛媛県松山市 / 当日予約OK", 4.8, 10, "always"],
    ["awa-care", "あわ訪問ケア", "nursing", "shikoku", 2500, 1, "徳島県徳島市 / 9:00〜17:00", 4.4, 6, "sometimes"],
    // 九州（沖縄を除く）
    ["hakata-kids", "はかたキッズ", "childcare", "kyushu", 1100, 3, "福岡県福岡市 / 営業時間 8:00〜18:00", 4.7, 22, "often"],
    ["hinokuni-sick", "ひのくに病児ケア", "sickchild", "kyushu", 2000, 4, "熊本県熊本市 / 当日予約OK", 4.8, 18, "always"],
    ["satsuma-nurse", "さつま訪問看護", "nursing", "kyushu", 2700, 1, "鹿児島県鹿児島市 / 9:00〜18:00", 4.5, 12, "sometimes"]
  ];
  CARE_ROWS.forEach(function (r) {
    SOURCES.push({
      id: r[0], kind: "dummy", type: "care", name: r[1], regions: [r[3]], area: r[6],
      rating: r[7], reviews: r[8], weekendRate: 0, fee: 0, sameDay: r[9],
      services: [{ id: r[2], category: r[2], name: CATEGORIES[r[2]].label, hourly: r[4], hours: r[5] }]
    });
  });

  /* ------------------------------------------------------------------
   * ダミー事業者のオファー生成（形は Kiyora の offers.json と同じ考え方）
   * ---------------------------------------------------------------- */
  function dummyOffers(src, dates, today) {
    var list = [];
    dates.forEach(function (date) {
      var dow = weekday(date);
      var weekend = dow === 0 || dow === 6;
      src.services.forEach(function (svc) {
        var h = hash(src.id + "|" + svc.id + "|" + date);
        var available;
        if (date === today) {
          available = src.sameDay === "always" ? true : h % (src.sameDay === "often" ? 6 : 3) !== 0;
        } else {
          available = h % 8 !== 0;
        }
        var rate = weekend ? src.weekendRate : 0;
        var base = svc.hourly * svc.hours;
        var total = Math.round(base * (1 + rate)) + src.fee;
        var tags = [];
        if (rate > 0) tags.push({ text: "土日 +" + Math.round(rate * 100) + "%", up: true });
        if (src.fee > 0) tags.push({ text: "出張費 ¥" + src.fee.toLocaleString("ja-JP"), up: true });
        if (src.type === "care" && svc.id === "sickchild") tags.push({ text: "当日予約OK", up: false });
        list.push({
          sourceId: src.id, providerName: src.name, type: src.type, category: svc.category,
          serviceId: svc.id, serviceName: svc.name, date: date, hours: svc.hours,
          total: total, hourly: Math.round(total / svc.hours), available: available,
          slotsLeft: available ? 1 + ((h >>> 3) % 4) : 0, url: null, external: false,
          area: src.area, rating: src.rating, reviews: src.reviews, tags: tags, dummy: true
        });
      });
    });
    return list;
  }

  /* ------------------------------------------------------------------
   * 公開JSONの取得（Kiyora と同じ形式のサイトならこの関数でそのまま読める）
   * ---------------------------------------------------------------- */
  var jsonCache = {};
  function fetchJson(url) {
    if (jsonCache[url]) return jsonCache[url];
    var p = new Promise(function (resolve, reject) {
      var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); reject(new Error("timeout")); }, 12000);
      fetch(url, ctrl ? { signal: ctrl.signal } : undefined).then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      }).then(function (json) { clearTimeout(timer); resolve(json); },
        function (err) { clearTimeout(timer); reject(err); });
    });
    p.catch(function () { delete jsonCache[url]; }); // 失敗したら次回やり直せるように
    jsonCache[url] = p;
    return p;
  }
  function withRef(url) {
    if (!url) return null;
    return url + (url.indexOf("?") > -1 ? "&" : "?") + "ref=" + encodeURIComponent(REF);
  }
  function mapJsonOffers(src, json, dates) {
    var wanted = {};
    dates.forEach(function (d) { wanted[d] = true; });
    return (json.offers || []).filter(function (o) { return wanted[o.date]; }).map(function (o) {
      return {
        sourceId: src.id, providerName: src.name, type: src.type,
        category: CATEGORIES[o.category] ? o.category : "special",
        serviceId: o.serviceId, serviceName: o.serviceName, date: o.date, hours: o.hours,
        total: o.total, hourly: o.effectiveHourly || Math.round(o.total / o.hours),
        available: !!o.available, slotsLeft: o.slotsLeft || 0, url: withRef(o.url), external: true,
        area: src.area, rating: null, reviews: null, dummy: false,
        tags: (o.adjustments || []).map(function (a) {
          var v = Math.round(Math.abs(a.rate) * 1000) / 10;
          return { text: a.label + " " + (a.rate > 0 ? "+" : "−") + v + "%", up: a.rate > 0 };
        })
      };
    });
  }

  /* ------------------------------------------------------------------
   * 検索（type / when / region で結果が決まる）
   * ---------------------------------------------------------------- */
  function normalizeParams(p) {
    p = p || {};
    return {
      type: TYPES[p.type] ? p.type : "housework",
      when: WHEN[p.when] ? p.when : "later",
      region: REGIONS.some(function (r) { return r.id === p.region; }) ? p.region : "kanto"
    };
  }

  function search(params) {
    var q = normalizeParams(params);
    var today = todayJST();
    var dates = q.when === "today" ? [today] : range(addDays(today, 1), WINDOW_DAYS);
    var sources = SOURCES.filter(function (s) { return s.type === q.type && s.regions.indexOf(q.region) > -1; });
    var errors = [];
    return Promise.all(sources.map(function (src) {
      if (src.kind === "dummy") return Promise.resolve(dummyOffers(src, dates, today));
      return fetchJson(src.base + src.offersPath).then(function (json) {
        var offers = mapJsonOffers(src, json, dates);
        if (!offers.length) errors.push({ source: src, message: "この日付のデータがありません" });
        return offers;
      }).catch(function (err) {
        errors.push({ source: src, message: "取得できませんでした（" + (err && err.message ? err.message : "error") + "）" });
        return [];
      });
    })).then(function (lists) {
      return {
        query: q, today: today, dates: dates, sources: sources, errors: errors,
        offers: [].concat.apply([], lists)
      };
    });
  }

  /* 条件から共有用リンクを作る（LINE のボタン用） */
  function buildUrl(params, base) {
    var q = normalizeParams(params);
    return (base || "") + "index.html?type=" + q.type + "&when=" + q.when + "&region=" + q.region;
  }

  global.Compare = {
    TYPES: TYPES, WHEN: WHEN, REGIONS: REGIONS, CATEGORIES: CATEGORIES, SOURCES: SOURCES,
    WINDOW_DAYS: WINDOW_DAYS, REF: REF,
    search: search, normalizeParams: normalizeParams, buildUrl: buildUrl,
    todayJST: todayJST, addDays: addDays, isDate: isDate, dateLabel: dateLabel, weekday: weekday
  };
})(window);
