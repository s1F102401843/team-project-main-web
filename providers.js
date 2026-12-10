/* ==========================================================================
   providers.js — 比較サイトのデータ層
   ・LINE の分岐と同じ 3条件（type / when / region）で検索する
   ・Kiyora は公開JSON（api/v1/offers.json）から取得する
   ・クラスの他チームのサイト（team-project リポジトリ）は JSON を公開していないため、
     各サイトの実際の料金式・対応県・予約可能日を「spec」として写して価格を計算する（kind:"spec"）
   ・残りの地域はサンプル（ダミー）で補っている（SHOW_SAMPLES = false で非表示）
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
    cleaning: { type: "housework", mark: "掃", label: "おそうじ", emoji: "✨", color: "#C8E6C9" },
    cooking: { type: "housework", mark: "食", label: "お料理", emoji: "🍳", color: "#FFE0B2" },
    laundry: { type: "housework", mark: "洗", label: "お洗濯", emoji: "👕", color: "#B3E5FC" },
    organizing: { type: "housework", mark: "整", label: "整理収納", emoji: "📦", color: "#D1C4E9" },
    special: { type: "housework", mark: "特", label: "スペシャル", emoji: "🌟", color: "#F8BBD0" },
    shopping: { type: "housework", mark: "買", label: "お買い物", emoji: "🛒", color: "#DCEDC8" },
    regular: { type: "housework", mark: "定", label: "定期プラン", emoji: "🔁", color: "#E1BEE7" },
    childcare: { type: "care", mark: "保", label: "一時保育", emoji: "🧸", color: "#FFE082" },
    sickchild: { type: "care", mark: "病", label: "病児保育", emoji: "🚑", color: "#81D4FA" },
    nursing: { type: "care", mark: "介", label: "訪問看護・介護", emoji: "🩺", color: "#F8BBD0" }
  };

  // 「翌日以降」で比べる日数（明日から何日ぶんか）
  var WINDOW_DAYS = 14;

  // 日付を指定できる、いちばん先の日（今日から何日後まで）
  var MAX_AHEAD = 60;

  // 比較サイトから予約へ送るときに付ける ref（Kiyora の予約ページに「◯◯から来ました」と出る）
  var REF = "support-hikaku";

  // 他チームのサイトを公開している場所（team-project リポジトリの Pages）。
  // 公開先が違う場合は、providers.js より前に <script>window.COMPARE_TEAM_BASE="https://…/";</script> を書けば上書きできる
  var TEAM_BASE = global.COMPARE_TEAM_BASE || "https://s1f102401618.github.io/team-project/";

  // spec 型の比較は「2時間利用した場合の合計金額」にそろえる（各サイトに2時間の選択肢がある）
  var COMPARE_HOURS = 2;

  // サンプル（ダミー）事業者を表示するか。授業の発表前に実サイトだけにしたいときは false
  var SHOW_SAMPLES = true;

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


  /* ---- クラスの他チームのサイト（実際の仕様を写したもの） ----
     出どころ：team-project リポジトリの各フォルダの index.html / app.js
     kind:"spec"  … 公開JSONが無いサイト。料金式・対応県・予約できる日を spec として持ち、価格を計算する
       leadDays   … 何日後から予約できるか（0 = 当日OK / 1 = 翌日から）
       price(h)   … そのサイトの料金式を h 時間ぶんで計算（null = サイトに料金の記載なし）
       tentative  … 対応地域がサイトに書かれておらず、比較サイト側で仮置きしている
       enabled    … false にすると検索の対象から外れる
     ※ 各サイトは予約を localStorage にしか保存しないため、空き状況は実データではなく目安 */
  function teamUrl(path) { return TEAM_BASE + path; }

  var TEAM_SPECS = [
    { // 関西チーム「matoi」 team-Kannsai/app.js … 単価×時間÷2 + 訪問料1,100円/回。予約は翌日から
      id: "matoi", name: "matoi（関西）", regions: ["kinki"], leadDays: 1, sameDay: "sometimes",
      areaText: "大阪・京都・兵庫・滋賀・奈良・和歌山", url: teamUrl("team-Kannsai/index.html#booking"),
      tags: [{ text: "訪問料 ¥1,100 込み", up: true }],
      services: [
        { id: "cleaning", category: "cleaning", name: "お掃除", price: function (h) { return 9900 * h / 2 + 1100; } },
        { id: "shopping", category: "shopping", name: "お買い物", price: function (h) { return 8800 * h / 2 + 1100; } },
        { id: "laundry", category: "laundry", name: "お洗濯", price: function (h) { return 8800 * h / 2 + 1100; } },
        { id: "cooking", category: "cooking", name: "お料理", price: function (h) { return 12100 * h / 2 + 1100; } }
      ]
    },
    { // 九州チーム「日々と、」 team-Kyuusyuu/app.js … 時間単価×時間。予約は当日から
      id: "hibito", name: "日々と、（九州）", regions: ["kyushu"], leadDays: 0, sameDay: "often",
      areaText: "福岡・佐賀・長崎・熊本・大分・宮崎・鹿児島", url: teamUrl("team-Kyuusyuu/booking.html"),
      tags: [],
      services: [
        { id: "cleaning", category: "cleaning", name: "お部屋のお掃除", price: function (h) { return 3300 * h; } },
        { id: "cooking", category: "cooking", name: "お料理・作り置き", price: function (h) { return 3850 * h; } },
        { id: "water", category: "cleaning", name: "水まわりのお掃除", price: function (h) { return 4400 * h; } },
        { id: "shopping", category: "shopping", name: "お買い物代行", price: function (h) { return 2750 * h; } }
      ]
    },
    { // 中部チーム「KASANE」 team-Tyuubu/index.html … 2時間あたりの定額。予約は当日から
      id: "kasane", name: "KASANE（中部）", regions: ["chubu"], leadDays: 0, sameDay: "often",
      areaText: "愛知・岐阜・三重・静岡・長野・山梨・新潟・富山・石川・福井", url: teamUrl("team-Tyuubu/index.html#booking"),
      tags: [{ text: "2時間ごとの定額", up: false }],
      services: [
        { id: "cleaning", category: "cleaning", name: "お掃除", price: function (h) { return 8800 * h / 2; } },
        { id: "shopping", category: "shopping", name: "お買い物", price: function (h) { return 6600 * h / 2; } },
        { id: "laundry", category: "laundry", name: "お洗濯", price: function (h) { return 7700 * h / 2; } },
        { id: "cooking", category: "cooking", name: "お料理", price: function (h) { return 11000 * h / 2; } }
      ]
    },
    { // 中国・四国チーム「こまめ」 Team-Sikoku-Tyuugoku … サイトに料金の記載がまだ無い。予約は当日から
      id: "komame", name: "こまめ（中国・四国）", regions: ["chugoku", "shikoku"], leadDays: 0, sameDay: "often",
      areaText: "鳥取・島根・岡山・広島・山口・徳島・香川・愛媛・高知", url: teamUrl("Team-Sikoku-Tyuugoku/index.html#booking"),
      tags: [{ text: "料金は未掲載", up: false }],
      services: [
        // 料金が決まったら、下の price を例）function (h) { return 3000 * h; } のように書き換える
        { id: "cleaning", category: "cleaning", name: "掃除", price: null },
        { id: "shopping", category: "shopping", name: "買い物", price: null },
        { id: "cooking", category: "cooking", name: "料理", price: null }
      ]
    },
    { // 定期便チーム「mellow」 Team-subusuku … 定期訪問のプラン料金（2時間 12,800円/回）。地域の記載なし
      id: "mellow", name: "mellow（定期訪問）", regions: ["kanto"], tentative: true, leadDays: 0, sameDay: "sometimes",
      areaText: "地域の記載なし（住所例が東京都のため関東に仮置き）", url: teamUrl("Team-subusuku/index.html#booking"),
      tags: [{ text: "毎週・隔週・毎月の定期", up: false }],
      services: [
        { id: "regular", category: "regular", name: "定期訪問プラン", price: function (h) { return { 2: 12800, 3: 17800, 4: 22800 }[h]; } }
      ]
    },
    { // 「LIVIA」 Team-All-2/js/booking.js … 8,800円/時間 + 交通費990円。地域の記載なし
      id: "livia", name: "LIVIA", regions: ["kanto"], tentative: true, leadDays: 0, sameDay: "often",
      areaText: "地域の記載なし（住所例が東京都のため関東に仮置き）", url: teamUrl("Team-All-2/booking.html"),
      tags: [{ text: "交通費 ¥990 込み", up: true }],
      services: [
        { id: "cleaning", category: "cleaning", name: "お掃除代行", price: function (h) { return 8800 * h + 990; } },
        { id: "cooking", category: "cooking", name: "お料理代行", price: function (h) { return 8800 * h + 990; } },
        { id: "laundry", category: "laundry", name: "洗濯・整理整頓", price: function (h) { return 8800 * h + 990; } }
      ]
    },
    { // 「まちの家事おたすけ便」 Team-Kakuyasu … Python+SQLite のサーバーが必要で GitHub Pages では動かない
      id: "otasuke", name: "まちの家事おたすけ便", regions: ["kanto"], tentative: true, leadDays: 1, maxDays: 60, sameDay: "sometimes",
      enabled: false, disabledReason: "サーバー(server.py)が必要で、GitHub Pages では動かないため対象外",
      areaText: "地域の記載なし", url: teamUrl("Team-Kakuyasu/index.html"),
      tags: [{ text: "1回あたりの定額", up: false }],
      services: [
        { id: "cleaning", category: "cleaning", name: "おそうじ", price: function () { return 1500; } },
        { id: "shopping", category: "shopping", name: "お買い物", price: function () { return 1000; } },
        { id: "laundry", category: "laundry", name: "お洗濯", price: function () { return 1500; } },
        { id: "cooking", category: "cooking", name: "お料理", price: function () { return 1500; } }
      ]
    }
  ];
  TEAM_SPECS.forEach(function (d) {
    SOURCES.push({
      id: d.id, kind: "spec", type: "housework", name: d.name, regions: d.regions,
      leadDays: d.leadDays, maxDays: d.maxDays, sameDay: d.sameDay, services: d.services, tags: d.tags,
      url: d.url, enabled: d.enabled, disabledReason: d.disabledReason, tentative: !!d.tentative,
      area: "対応：" + d.areaText + (d.tentative ? "（比較サイト側の仮設定）" : ""), rating: null
    });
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
      id: d.id, sample: true, enabled: SHOW_SAMPLES, kind: "dummy", type: "housework", name: d.name, regions: d.regions,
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
      id: r[0], sample: true, enabled: SHOW_SAMPLES, kind: "dummy", type: "care", name: r[1], regions: [r[3]], area: r[6],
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
   * spec 型（他チームのサイト）のオファー生成
   *   価格は各サイトの料金式どおり。空き状況は実データが無いので目安（日付から決まる固定の値）
   * ---------------------------------------------------------------- */
  function specOffers(src, dates, today) {
    var list = [];
    var first = addDays(today, src.leadDays || 0);
    var last = src.maxDays != null ? addDays(today, src.maxDays) : null;
    dates.forEach(function (date) {
      if (date < first || (last && date > last)) return;
      src.services.forEach(function (svc) {
        var h = hash(src.id + "|" + svc.id + "|" + date);
        var available = date === today ? h % (src.sameDay === "often" ? 6 : 3) !== 0 : h % 8 !== 0;
        var total = svc.price ? svc.price(COMPARE_HOURS) : null;
        if (total !== null && total !== undefined) total = Math.round(total); else total = null;
        list.push({
          sourceId: src.id, providerName: src.name, type: src.type, category: svc.category,
          serviceId: svc.id, serviceName: svc.name, date: date, hours: COMPARE_HOURS,
          total: total, hourly: total === null ? null : Math.round(total / COMPARE_HOURS),
          available: available, slotsLeft: available ? 1 + ((h >>> 3) % 3) : 0,
          url: withRef(src.url), external: true, estimated: true,
          area: src.area, rating: null, reviews: null, tags: (src.tags || []).slice(), dummy: false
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
    var hashAt = url.indexOf("#");
    var hash = hashAt > -1 ? url.slice(hashAt) : "";
    var head = hashAt > -1 ? url.slice(0, hashAt) : url;
    return head + (head.indexOf("?") > -1 ? "&" : "?") + "ref=" + encodeURIComponent(REF) + hash;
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

  // 比べる日付のならび。日付が指定されていれば、その日が入る14日間にする
  function windowDates(q, date, today) {
    if (q.when === "today") return [today];
    var first = addDays(today, 1);
    var last = addDays(today, MAX_AHEAD);
    var start = first;
    if (isDate(date) && date >= first && date <= last) {
      start = addDays(date, -3);
      if (start < first) start = first;
      var maxStart = addDays(last, -(WINDOW_DAYS - 1));
      if (start > maxStart) start = maxStart;
    }
    return range(start, WINDOW_DAYS);
  }

  function search(params) {
    var q = normalizeParams(params);
    var today = todayJST();
    var dates = windowDates(q, params && params.date, today);
    var sources = SOURCES.filter(function (s) {
      return s.enabled !== false && s.type === q.type && s.regions.indexOf(q.region) > -1;
    });
    var errors = [];
    var notes = [];
    if (q.when === "today") {
      sources.forEach(function (s) {
        if (s.leadDays > 0) notes.push({ source: s, message: "当日利用は受け付けていません（翌日以降の予約のみ）" });
      });
    }
    return Promise.all(sources.map(function (src) {
      if (src.kind === "dummy") return Promise.resolve(dummyOffers(src, dates, today));
      if (src.kind === "spec") return Promise.resolve(specOffers(src, dates, today));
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
        query: q, today: today, dates: dates, sources: sources, errors: errors, notes: notes,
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
    WINDOW_DAYS: WINDOW_DAYS, MAX_AHEAD: MAX_AHEAD, REF: REF, TEAM_BASE: TEAM_BASE, COMPARE_HOURS: COMPARE_HOURS,
    search: search, normalizeParams: normalizeParams, buildUrl: buildUrl,
    todayJST: todayJST, addDays: addDays, isDate: isDate, dateLabel: dateLabel, weekday: weekday
  };
})(window);
