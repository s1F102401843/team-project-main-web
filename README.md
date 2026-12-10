# サポートサービス比較（家事・育児・介護）

授業用の架空の比較サイトです。家事の事業者は次の3通りで取り込んでいます。

| 取り込み方 | 事業者 | 中身 |
| --- | --- | --- |
| 公開JSONを取得（`kind:"json"`） | Kiyora 家事サポート | 本物の料金・空き |
| 各サイトの仕様を反映（`kind:"spec"`） | matoi（関西）／日々と、（九州）／KASANE（中部）／こまめ（中国・四国）／mellow／LIVIA | 各チームのサイトにある**料金式・対応県・予約できる日**どおりに価格を計算。空き状況は目安 |
| サンプル（`kind:"dummy"`） | サンプル家事A〜C、育児・介護の各事業者 | ダミー |

> 他チームのサイトは予約を各自のブラウザ（localStorage）にしか保存せず、料金データを公開していません。そのため比較サイトは、各サイトの `index.html` / `app.js` に書かれている料金式を `providers.js` に写して計算しています。**他チームが料金を変えたら `providers.js` の `TEAM_SPECS` も直してください。**

## 他チームのサイトの仕様（`providers.js` の `TEAM_SPECS`）

比較は「2時間利用した場合の合計金額」にそろえています（`COMPARE_HOURS`）。

| サイト | 地域 | 料金式（2時間のとき） | 予約できる日 |
| --- | --- | --- | --- |
| matoi（関西） | 近畿 | 単価÷2×時間＋訪問料1,100円。掃除11,000／買い物9,900／洗濯9,900／料理13,200 | 翌日から |
| 日々と、（九州） | 九州 | 時間単価×時間。掃除6,600／料理7,700／水まわり8,800／買い物5,500 | 当日から |
| KASANE（中部） | 中部（三重を含む10県） | 2時間定額。掃除8,800／買い物6,600／洗濯7,700／料理11,000 | 当日から |
| こまめ（中国・四国） | 中国・四国 | **サイトに料金の記載なし**（画面では「料金は公式サイトで確認」） | 当日から |
| mellow | 関東（仮置き） | 定期訪問の1回料金。2時間12,800円（3時間17,800／4時間22,800） | 当日から |
| LIVIA | 関東（仮置き） | 8,800円×時間＋交通費990円＝18,590円 | 当日から |
| まちの家事おたすけ便 | — | 1,500円/回（買い物1,000円）。**サーバー（Python）が必要で GitHub Pages では動かないため、比較の対象外** | 翌日から60日先まで |

- こまめに料金が入ったら、`providers.js` の `komame` の `price: null` を `function (h) { return 3000 * h; }` のように書き換えます。
- mellow・LIVIA はサイトに地域の記載がなく、住所の例が東京都のため**関東に仮置き**しています（`regions` で変更）。
- おたすけ便を対象に戻すときは、サーバーを公開できる場所に置いたうえで `enabled: false` を消します。
- 他チームのサイトの公開場所は `TEAM_BASE`（初期値 `https://s1f102401618.github.io/team-project/`）です。別の場所で公開したときは、`providers.js` より前に `<script>window.COMPARE_TEAM_BASE = "https://…/";</script>` を書くか、`TEAM_BASE` を直してください。
- 発表前にサンプルを消して実サイトだけにしたいときは、`SHOW_SAMPLES = false` にします。

## LINE から開くリンク（32通り）

LINE の分岐（ジャンル2 × 利用日2 × 地域8）を、URL のパラメータにしています。
このリンクを開くと、**検索が終わった状態**の結果がすぐに表示されます。

```
index.html?type=housework&when=today&region=kanto
```

| パラメータ | 値 |
| --- | --- |
| `type` | `housework`（家事）／`care`（育児・介護） |
| `when` | `today`（当日利用）／`later`（翌日以降） |
| `region` | `hokkaido` `tohoku` `kanto` `chubu` `kinki` `chugoku` `shikoku` `kyushu`（沖縄は除く） |
| `date`（任意） | `2026-12-12` など。`when=later` のとき、日付まで指定 |

**32通り全部のリンクは `links.html` で一覧できます。** 1件ずつコピー、またはCSVで一括コピー・ダウンロードできます。
公開後は `https://<アカウント>.github.io/<リポジトリ名>/links.html` を開いてください。

- 値が間違っていた場合（例：`region=okinawa`）は、`housework` / `later` / `kanto` で表示します。
- `when=later` は、明日から14日間を比べます。日付を指定しなければ、各サービスの最安日を表示します。
- 画面の「日付を指定」で、今日から60日先までの日付を選べます（今日を選ぶと「当日利用」に切り替わります）。選んだ日を含む14日間が日付のならびに出ます。`providers.js` の `MAX_AHEAD` で上限を変えられます。

## ファイル

| ファイル | 内容 |
| --- | --- |
| `index.html` / `index-script.js` / `index-style.css` | 比較画面 |
| `providers.js` | データの取得元（Kiyora・他チームの仕様・ダミー事業者）と検索の処理 |
| `links.html` / `links-script.js` | 32通りのリンク一覧 |
| `confirm.html` / `confirm-script.js` / `confirm-style.css` | 予約確認（ダミー事業者の予約をこの端末に保存） |

## 他のサイトを比較に加える

クラスの他のサイトが、Kiyora と同じ形式のJSON（`/api/v1/offers.json`）を公開していれば、`providers.js` に **ほぼ1ブロック足すだけ**で比較に入ります。

```js
SOURCES.push({
  id: "other-site",              // 英数字の名前（重複しないように）
  kind: "json",
  type: "housework",             // "housework" か "care"
  name: "表示する事業者名",
  base: "https://<アカウント>.github.io/<リポジトリ名>",
  offersPath: "/api/v1/offers.json",
  regions: ["kanto", "chubu"],   // 対応している地域
  area: "対応：関東・中部"
});
```

JSON の各オファーに必要な項目は、`category`、`serviceId`、`serviceName`、`date`（YYYY-MM-DD）、`hours`、`total`（税込・円）、`available`（true/false）、`url` です。
形式が違う場合は、`providers.js` の `mapJsonOffers` を参考に変換を書きます。

サンプル事業者（`サンプル家事A〜C`、育児・介護の各地域）は、実際のサイトに置き換えたら消すか、`SHOW_SAMPLES = false` で非表示にしてください。

## 公開（GitHub Pages）

1. GitHub Desktop で変更をコミットして Push します。
2. リポジトリの Settings → Pages で、ブランチを `main`、フォルダを `/ (root)` にして保存します。

## 注意

- Kiyora の「対応エリア」は、比較サイト側で仮に決めたものです（`providers.js` の `KIYORA_REGIONS`）。
- 「当日利用」で検索したとき、翌日からしか予約できないサイト（matoi）は結果に出ず、画面に理由を表示します。
- 他チームのサイトの空き状況は目安です（日付から決まる固定の値）。実際の空きは各サイトで確認します。
- Kiyora のデータが取得できないときは、画面に通知を出して、ほかの事業者だけを表示します。
