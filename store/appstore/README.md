# App Store の掲載一式

掲載文（37ロケール）と、ゲームの実際の画面から作るスクリーンショット、App Store Connect への反映スクリプトです。

| ファイル | 中身 |
|---|---|
| `listing/*.json` | 名前、サブタイトル、キーワード、宣伝文、説明、アプリ内商品、画像の見出し |
| `listing.mjs` | 上をまとめ、Apple の字数制限を調べる（`node store/appstore/listing.mjs`） |
| `capture.mjs` | 6場面を各言語・iPhone・iPad で撮る |
| `compose.mjs` | 見出しと画面を組んで提出サイズの JPEG にする（1320×2868、2064×2752） |
| `review.mjs` | 全言語を1ページで確認できる HTML を作る |
| `publish.mjs` | `check` / `withdraw` / `text` / `shots` / `settings` / `submit` |

## 作り直し方

審査に出すコミットを別の worktree に取り出し、手元のサーバー向けにビルドして撮ります。

```bash
VITE_SERVER=http://localhost:8799 npm run build:store
```

```bash
npx wrangler dev --local --port 8799 --var MODERATION:off
```

```bash
node store/appstore/capture.mjs <撮影先>
```

```bash
node store/appstore/compose.mjs <撮影先> store/appstore/out
```

`publish.mjs` は環境変数 `ASC_KEY_ID` と `ASC_ISSUER_ID`、`~/.appstoreconnect/private_keys/AuthKey_<ID>.p8` を使います。

画像の差し替え前に対象の全ロケールと全 JPEG ファイル（両端末・6枚ずつ）を検査します。指定ミスでは一切削除しません。アップロード失敗時は直ちに停止しますが、Apple の画像差し替えはトランザクションではないため、旧画像の控えを必ず保管し、失敗したセットを確認してから再実行してください。

審査待ちの間は画像を差し替えられないため、順番は `withdraw` → `text` → `shots` → `settings` → `submit` です。`withdraw` すると審査の順番待ちは最初からになります。

`settings` は主言語を英語（US）、年齢制限を 13+ にします（アプリが Teen 向けまでの広告を出すため）。アプリ内商品の説明には「★」などの記号を使えません（Apple が 409 で弾きます）。

## 決まりごと

- 画像と掲載文に、審査に出すビルドに無い機能を載せない。
- 画像に価格や「無料」を入れない。
- 最初の3枚で、何のゲームで何が面白いかが伝わる順にする（蹴る → 体を読む → 止める）。
- キーワードの上限は100文字（日本語は181バイトでも受け付けられることを確認済み）。名前とサブタイトルにある語は入れない。
