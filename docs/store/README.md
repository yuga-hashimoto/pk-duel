# ストアに出すための一式

掲載文、画像、公開までの手順です。画像はゲームの実際の画面から `scripts/store-shots.mjs` で作り直せます。

| ファイル | 使う所 |
|---|---|
| `shots/play-ja-*.jpg` `play-en-*.jpg` (1080×1920) | Google Play のスマートフォンの画像 |
| `shots/ios-ja-*.jpg` `ios-en-*.jpg` (1320×2868) | App Store の iPhone の画像(いちばん大きい画面) |
| `shots/ipad-ja-*.jpg` `ipad-en-*.jpg` (2064×2752) | App Store の iPad 13インチの画像。iPadでも動くアプリなので必要 |
| `feature.jpg` (1024×500) | Google Play のフィーチャー グラフィック |

## 掲載文

### 日本語

- **名前**(30文字まで): ピケスタ - 3D PK対戦サッカー
- **サブタイトル**(App Store、30文字まで): 体を読んで勝つ、1対1のPKゲーム
- **短い説明**(Google Play、80文字まで): 相手の腰と軸足を読め。スワイプで蹴る、飛ぶ。世界の誰かや友だちと1対1で戦う3D PKゲーム。
- **キーワード**(App Store、100文字まで): `サッカー,PK,ペナルティ,キーパー,シュート,対戦,フリーキック,スポーツ,ゴール,カード,育成,友達,オンライン,オフライン,暇つぶし`

> 相手の体に、答えが出ている。
>
> ピケスタは、読み合いで勝負する3DのPK対戦ゲームです。腰の向き、軸足のつま先、肩の動き。キーパーもキッカーも、体のどこかに本音が出ます。フェイントで隠すか、見抜くか。蹴る側と守る側の両方で、1対1の駆け引きを楽しめます。
>
> ■ スワイプ1回で、キックのすべてが決まる
> 速さが球の強さに、指の動きの形が蹴り方に。インサイド、強打、巻く、アウト、無回転、地を這う球、チップの7種類を蹴り分けます。
>
> ■ 世界の誰かと、友だちと
> 近い腕の相手と対戦し、毎月のランキングを競います。相手が見つからないときは、AIと表示されたCPUのチームと対戦します。友だちとは、リンクを送るだけですぐに対戦できます。
>
> ■ 260人の選手から、6人のチームを
> 助走のフォームも得意なキックも違う、架空の選手たち。集めて、育てて、自分だけの6人を選びましょう。
>
> ■ 1日1回のデイリーチャレンジ
> 全員が同じ条件の5本勝負。通信がなくても、CPU戦、カップ戦、練習が遊べます。
>
> 全画面広告とバナーはありません。動画広告は、自分で見ると選んだときだけ流れます。スタミナ制もありません。
>
> アプリ内で「ジェム」と「シーズンパス」を販売しています。スカウトはランダムで選手が出る仕組みで、提供割合はゲーム内に表示しています。選手、クラブ、スタジアムはすべて架空のものです。

### English

- **Name** (30): PK Stars: Penalty Shootout 3D
- **Subtitle** (App Store, 30): Read the keeper. Win the duel.
- **Short description** (Google Play, 80): Read the hips, swipe to shoot or dive. 3D penalty duels online and with friends.
- **Keywords** (App Store, 100): `soccer,football,goalkeeper,free,kick,goal,save,duel,pvp,1v1,cards,offline,multiplayer,striker,final`

> The answer is in their body.
>
> PK Stars is a 3D penalty shootout about reading each other. Hips, plant foot, shoulders: everybody gives something away. Hide it with a fake, or see through theirs. You take penalties and you save them, one against one.
>
> ONE SWIPE IS THE WHOLE KICK
> Speed sets the power, the shape of the swipe sets the kick: side-foot, power, curl, outside, knuckle, low drive or chip.
>
> AGAINST THE WORLD, OR A FRIEND
> Meet players near your level and climb the monthly ranking. If nobody is around, you play a CPU team that is marked as AI. For a friend, one link is enough.
>
> 260 PLAYERS, A TEAM OF SIX
> Fictional players with run-ups and signature kicks of their own. Collect them, train them, pick your six.
>
> ONE DAILY CHALLENGE
> Five kicks, the same for everybody. CPU matches, a cup and practice work without a connection.
>
> No full-screen ads and no banners: a video plays only when you choose to watch one. No energy timer.
>
> Gems and a season pass are sold in the app. Scouting gives random players, and the odds are shown in the game. All players, clubs and stadiums are fictional.

## 公開までの手順

上から順に進めます。★は、アカウントの持ち主にしかできません。

1. (任意)独自ドメインを使うなら、取得して Cloudflare の Workers → `pk-duel` → Settings → Domains & Routes で割り当てる。リンクも検索もこの住所にたまるので、宣伝を始める前に決める。後から変えると、端末の中の記録(ログインしていない人のアカウント)は引き継がれず、アプリのリンクのホスト名も変えてビルドし直す([README](../../README.md#リンクをアプリで開く))。使わないなら、今の公開アドレスのままでよい。
2. ★ GitHub の変数 `SERVER_URL` と `.env.store.local` の `VITE_SERVER` を、その住所にする。
3. ★ `npx wrangler secret put ADMIN_KEY` を登録する。通報の確認と、[遊ばれ方と売上の数字](../../README.md#遊ばれ方と売上を見る)に必要。
4. ★ Google と Apple のログインを設定する([README](../../README.md#ログインと通報の設定))。機種変更で消えないことは、課金する人にとって前提になる。
5. ★ App Store Connect と Play Console で有料アプリの契約、税、口座を登録し、`src/core/shop.ts` と同じIDの商品を5つ作る。RevenueCat に両方のアプリをつなぎ、`REVENUECAT_HOOK` を登録する。
6. ★ 特定商取引法の表示(`public/legal/commerce.html`)を確認する。連絡先が公開の GitHub Issues だけなので、購入者が個人情報を書かずに連絡できるメールアドレスを足す。
7. ★ Google Play はクローズドテストを始める。2023年11月13日より後に作った個人アカウントは、12人以上が14日間続けて参加しないと製品版を申請できない([Google](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en))。いちばん時間がかかるので、最初に人を集める。
8. 上の掲載文と画像を登録する。App Store のサポートURLとマーケティングURLには、`<住所>/ja` と `<住所>/about` を使う。
9. ★ 年齢区分とデータの申告に答える。仮想のコインを賭けること、ランダムなアイテムの販売、他人に見える写真と名前、広告IDの利用、最後に遊んだ日の保存を、ありのまま申告する。
10. ★ 審査に出す。
11. ★ リンクをアプリで開く設定をする([README](../../README.md#リンクをアプリで開く))。Apple の App ID で Associated Domains を有効にし(アプリを署名する前に)、`APPLE_TEAM_ID` を登録する。公開されたら `APP_STORE_ID` と `PLAY_STORE` を入れる。Google Play の署名の指紋は `ANDROID_CERTS` に足す。

## 公開したあとに見る数字

最初の30日は、宣伝費をかける前に継続率を見ます。数字は `api/admin/metrics` で取れます。

- `first_match ÷ join` が低い → 最初の説明か、読み込みの重さでやめている。
- `d1 ÷ join` が低い → 1試合目の手ごたえか、翌日に戻る理由が足りない。
- `join:invite ÷ match:friend` が低い → 招待が既存の人の間だけで回っている。
- `match:cpu` が `match:human` よりずっと多い → 人が足りない。宣伝は時間帯を絞って、同じ時間に集める。
- `ad:coins ÷ active` と `payers ÷ join` → 収益は、継続率が落ち着いてから触る。

## 告知文の下書き

投稿はまだしていません。`<住所>` を入れ、短い動画(15秒ほど。読み勝って逆を突く1本)を付けて使ってください。

- **X(日本語)**: 個人開発で、体を読んで勝負する3DのPKゲームを作りました。腰と軸足は嘘をつけません。ブラウザで無料、登録なし。リンクを送れば友だちとすぐ対戦できます。 `<住所>/?via=share&hl=ja`
- **X (English)**: I made a 3D penalty game where the body gives it away: hips and plant foot never lie, everything else can. Free in the browser, no sign-up, and a link is all a friend needs. `<住所>/?via=share`
- **Reddit (r/WebGames など。各コミュニティの宣伝の決まりを先に読む)**: PK Stars – a 3D penalty shootout about reading your opponent. I'm the developer. The CPU keeper only sees what you see: your body, with a human reaction time. I'd love to hear whether the tells are too easy or too hard to read.
