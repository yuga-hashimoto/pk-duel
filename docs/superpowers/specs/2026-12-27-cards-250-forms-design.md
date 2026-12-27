# 250人の選手と、カードごとに決まった蹴り方

## 決めたこと
- カードは62人から250人へ。既存62人のid・★・能力・名前は変えない(持っている人のカードを守る)。
- 蹴り方(フォーム)は26種類。**1枚のカードに1つ、固定**。助走の種類もフォームが決め、試合中に選ぶ画面と操作(R、十字の上下)はなくす。
- 球種(7種類)は今までどおりスワイプの形で打ち分ける。

## フォーム `src/core/motion/forms.ts`
`FORMS: Record<FormId, KickForm>`、`FORM_ORDER`。`KickForm = { runUp: RunUp; angle?: number; ritual; carry; steps; swing; finish }`。
- `runUp` は既存の5種類のどれか。速さ・ばらつき・体の合図の隠れ方・長さは `RUN_UPS` のまま使う。フォームで球の性能は変わらない。
- `ritual` 蹴る前の立ち姿 / `carry` 助走中の腕と上体 / `steps` 歩幅と横ぶれ / `swing` `SWINGS` への倍率 / `finish` 蹴った後 (t>0.15、setMoodの前後で跳ねない)。
- 同じフォームでもカードごとに少し違う: `flair = 0.75..1.15` を id のハッシュから決め、腕と上体の振れ幅に掛ける。
- **公平さ:** `ShooterCues` の値と、腰・軸足が示す本当の向きには触れない。上体と腕の演出は t=-0.42 から -0.2 で通常のスイングへ戻す。ボールに触れる瞬間の足の位置(t=0)は全フォームで同じ。足は滑らない、地面にもぐらない。
- 決定的であること(Math.random、Date は使わない)。オンラインの両者とサーバーで同じ結果になる。

| id | 日本語 | English | runUp | 動き |
|---|---|---|---|---|
| classic | 王道 | Classic | normal | 今の標準の動き |
| sidewinder | 回り込み | Sidewinder | normal | 角度0.95で大きく外から |
| crane | 鶴の構え | Crane | normal | 両腕を高く上げて片足で構え、高く蹴り上げる |
| robot | 機械歩行 | Clockwork | normal | 腕が段階的に動く |
| spin | 旋風 | Whirlwind | normal | 蹴った後に体が1回転する |
| whip | むち打ち | Whiplash | normal | 大きな振りかぶりと高い振り抜き |
| prayer | 祈り | Prayer | normal | 胸の前で手を合わせてから走る |
| statue | 仁王立ち | Power Stance | long | 足を開き、腕を体の横で張って深呼吸 |
| sprint | 全力疾走 | Full Sprint | long | 腕を大きく速く振る |
| straight | 一直線 | Straight Line | long | 角度0.1でまっすぐ |
| bull | 猛牛 | Raging Bull | long | 低い前傾、足で地面をかいてから突進 |
| leap | 飛翔 | Leap | long | 蹴った勢いで高く跳ぶ |
| wings | 大鷲 | Eagle | long | 両腕を水平に広げたまま走る |
| stutter | 小刻み | Quick Feet | stop | 細かい足踏み |
| freeze | 急停止 | Dead Stop | stop | 途中で完全に止まり、腕も固まる |
| emperor | 王の歩み | Royal Walk | stop | 手を後ろに組み、胸を張ってゆっくり |
| drunk | 千鳥足 | Stagger | stop | 上体が左右にゆらゆら |
| skip | スキップ | Skip | hop | 腕を交互に高く |
| floater | 空中散歩 | Air Walk | hop | 宙で両腕を広げて長く浮いて見える |
| dancer | 舞 | Dancer | hop | 腰と腕がリズムを刻む |
| bouncer | 弾むつま先 | Bouncer | hop | 構えの間つま先で弾み続ける |
| oneStep | ワンステップ | One Step | short | 予備動作なし |
| ninja | 忍び走り | Shadow Run | short | 両腕を後ろへ流して低く |
| iai | 居合 | Quick Draw Blade | short | 片手を腰に当てて静止、一瞬で振り抜く |
| toePoke | つま先突き | Toe Poke | short | 振りかぶらず短く突く |
| gunslinger | 早撃ち | Gunslinger | short | 両手を腰の横に垂らしてにらむ |

### つなぎ込み
- `ShooterProfile.form: FormId`(必須)。`runUps` は廃止し、フォームの `runUp` に一本化。`ShooterSkill.form` も持たせ、`takerSkill` がカードから入れる。`PLAIN_SHOOTER.form = 'classic'`。
- `KickSim`: 人もCPUもフォームから助走と動きを決める。`choose()` は廃止。練習の台本だけは `KickOptions.runUp` で助走を指定できる。
- オンライン: サーバーが `takerAt` のカードのフォームから `runUp` を決め、クライアントが送る値は無視する。CPUの番と時間切れの `'normal'` も同じ。`PROTOCOL` を5へ。
- 古いアプリは新しい選手を知らず、受け取ると壊れる。`ODDS_SHOWN` に枚数を足し、`draw`/`piggy`/`road` は同じ値がなければ `fail('old', 409)`。
- 画面: カードの詳細に「フォーム: 名前」。試合の「蹴り方」ボタンはフォーム名を出し、開くと球種のスワイプ表だけを見せる。`KeyPicker` の助走の列、`hub.onRunUp`、`settings.runUp`、使わなくなった文言を消す。設定の古い値は `sanitize` が捨てる。
- 既存40人のフォームは下の表。それぞれ今まで一番多かった助走と同じ `runUp` にしてある。

draven toePoke / han floater / aoi classic / vega sprint / sorel straight / nyberg freeze / okoro dancer / moreau sidewinder / sato oneStep / manabu prayer / gen classic / tome classic / pochi bouncer / djken skip / homura statue / kero floater / rabi oneStep / jesse freeze / nico classic / linlin classic / zon drunk / garo statue / pipi robot / ragna bull / elsol leap / mirabel spin / garuru whip / kawa sidewinder / bones stutter / same whip / tsurugi emperor / hayate ninja / vladis crane / nefer crane / leon prayer / raigo wings / suzaku spin / ryuga leap / zero robot / astra whip

## 選手 `src/core/cards/more/`
- 名簿は `docs/superpowers/specs/2026-12-27-roster.tsv`。id・名前・★・フォーム・得意技はこのとおり。変えない。
- `takers1.ts`〜`takers5.ts`、`keepers.ts` に置き、`takers.ts` の `taker()`、`keepers.ts` の `keeper()` を使う。TAKERS/GOALIES の末尾に足す(順番を変えると今日の選手などがずれるため、既存は先頭のまま)。
- 能力は既存の同じ★と同じ幅。★ごとの総合力 `overall`: ★1 60〜69、★2 67〜75、★3 75〜83、★4 84〜91、★5 91〜96。全員同じ形にせず、得意・不得意をはっきりつける。得意技に合わせる(curl→曲がり、instep/knuckle→速さ、inside→正確さ、panenka/outside→駆け引き、low→タイミング)。
- `tag` 日本語16文字以内。`note` `hint` は既存と同じ長さと調子の1〜2文。`note` は人柄や由来の小ネタ、`hint` は対戦相手への本当に役立つ助言(フォームと得意技に触れる)。使い回しは禁止。英語は ASCII だけ。
- 見た目は既存のギアの組み合わせと色だけで作る。動物の頭、面、兜などは `headless: true`。肌・髪・ユニフォーム・色が隣の選手と重ならないようにする。国や民族をからかう表現、実在の選手・作品のキャラクターを思わせる見た目や文は使わない。
- 画像: `public/cards/<id>.webp`(`npm run portraits`)。`portrait()` の版を `v=3`。
- 言語: 30言語の `locales/*.json` の `cards` に4つの文(名前・tag・note・hint)、`ui` にフォーム名。

## 数
★1 54 / ★2 74 / ★3 68 / ★4 36 / ★5 18(選手178、キーパー72)。提供割合は★ごとなので変わらない。
