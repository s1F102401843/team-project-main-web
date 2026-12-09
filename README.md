# サポートサービス比較（家事・育児・介護）

授業用の架空の比較サイトです。料金・空き状況・事業者はダミーで、**Kiyora 家事サポート**だけは公開されている本物のJSONから料金を取得しています。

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

## ファイル

| ファイル | 内容 |
| --- | --- |
| `index.html` / `index-script.js` / `index-style.css` | 比較画面 |
| `providers.js` | データの取得元（Kiyora・ダミー事業者）と検索の処理 |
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

ダミー事業者（`サンプル家事A〜C`、育児・介護の各地域）は、実際のサイトに置き換えたら `SOURCES` から消してください。

## 公開（GitHub Pages）

1. GitHub Desktop で変更をコミットして Push します。
2. リポジトリの Settings → Pages で、ブランチを `main`、フォルダを `/ (root)` にして保存します。

## 注意

- Kiyora の「対応エリア」は、比較サイト側で仮に決めたものです（`providers.js` の `KIYORA_REGIONS`）。
- Kiyora のデータが取得できないときは、画面に通知を出して、ほかの事業者だけを表示します。
