# リンクをアプリで開く設計(2026-12-30)

## 目的

遊ぶ場所をアプリに寄せる。招待や挑戦状のリンクは、アプリがあればアプリで開き、なければストアへ案内する。
独自ドメインは取らない。今のサーバーのアドレスをそのまま使う。

## 1. サーバーの証明ファイル(`server/appLinks.ts`)

- `GET /.well-known/apple-app-site-association`(`application/json`、拡張子なし)
  - `appIDs` は `<APPLE_TEAM_ID>.<APPLE_BUNDLE_ID>`。`APPLE_TEAM_ID` は既にある secret の名前。なければ 404。
  - 対象は `/` で `via` が付いたものだけ。規約やプライバシーのページ、ふつうの `/` はブラウザで開く。
- `GET /.well-known/assetlinks.json`
  - `package_name` は `app.pkduel.game`。指紋は変数 `ANDROID_CERTS`(カンマ区切り)。形の合わないものは出さない。1つもなければ 404。
  - 既に配っているAPKの指紋を入れておく。Google Play の署名は別の鍵なので、Play Console に登録した後に足す。
- `wrangler.jsonc` の `run_worker_first` に `/.well-known/*` を足す。

## 2. アプリの受け口

- `@capacitor/app` を足す。
- iOS: `App.entitlements` に `applinks:<ホスト>`。`App.swift` は既に渡しているので変えない。
- Android: `autoVerify` 付きの `intent-filter`(https、同じホスト、`path="/"`)。
- `src/app/appLinks.ts`: 起動時の `getLaunchUrl` と、起動中の `appUrlOpen` を受ける。
  - `SERVER` と同じ origin で、`via` があるものだけ。ほかは無視する。
  - ホームにいるときはすぐ使う。試合、練習、結果などの間は邪魔をせず、次にホームへ戻ったときに使う。後から来たものが勝つ。
  - 招待は `seek`、挑戦状は `dare` の札、点数なしのデイリーは `startDaily`。Web版の起動時と同じ関数にまとめる。
  - Androidは「最近使ったアプリ」から開き直すと、古い起動URLをもう一度渡す。使ったURLと時刻を端末に残し、招待の有効時間(`INVITE`)を過ぎた同じURLは無視する。
  - 新しい端末では、アカウントを作る前に `club.via` に入れる。

## 3. アプリがない人の案内(Web版)

- サーバーの変数 `APP_STORE_ID` と `PLAY_STORE`("1" で公開済み)。どちらも最初は空。
- 空の間は、今と同じくブラウザで遊べる。審査が通ってから値を入れて切り替える。ゲームの再ビルドは要らない。
- `/` を返すとき、`via` があり、端末のストアが公開済みなら、サーバーが案内ページを返す(3Dの部品は読み込ませない)。
  - iPhone と iPad は App Store、Android は Google Play。パソコンと、検索のロボットは今までどおり。リンクの紹介画像と文章も今までどおり出る。
  - 中身: 紹介画像、招待か挑戦状の一言、ストアのボタン、「入れた後に、このリンクをもう一度開く」、小さく「ブラウザで続ける」。
  - 「ブラウザで続ける」は `&web=1` を付けた同じリンク。そのときは案内を出さない。ゲームは `web` もアドレスから消す。
  - ストアのアドレスには、流入元を見分ける値だけを付ける(App Store の `ct`、Google Play の `referrer`)。招待番号は入れない。
  - 言葉は日本語と英語。リンクの紹介文と同じ決め方(`hl`、`Accept-Language`)。
- App Store が公開済みなら、`/`、`/about`、`/ja` に Safari のアプリ案内(`apple-itunes-app`)を足す。
- Service Worker が `/` を端末の控えから返すと、案内が出ない。`via` 付きの `/` は控えを使わず、必ずサーバーへ取りに行く。つながらないときだけ控えを使う。

## 4. 書類

- `README.md` と `docs/store/README.md`: 独自ドメインを「任意」にする。公開後に入れる値(`APP_STORE_ID`、`PLAY_STORE`、`ANDROID_CERTS`、`APPLE_TEAM_ID`)と、Apple の App ID で Associated Domains を有効にすることを書く。

## やらないこと

- ブラウザ版の停止。サーバーと同じ場所で動いていて、ストアに出そろうまでは唯一の行き先でもある。
- インストール後に招待番号を自動で引き継ぐこと(外部の計測サービスが要る)。
- 申請中の iOS 1.0 への変更。次の版から効く。

## 確認

- 単体: 証明ファイルの中身と404、端末の見分け、案内の条件(空の値、`web=1`、パソコン、ロボット)、アドレスに余計な文字が入らないこと、よその origin の無視、試合中の後回し、古い起動URLの無視。
- 通し: 変数を入れたサーバーで、iPhone、Android、パソコンの3通り。320px幅。値が空なら今と同じ動き。
