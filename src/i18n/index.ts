import type { Text } from '../core/roster';
import type { ReasonCode } from '../core/session';
import { CLUB } from './club';
import { PROFILE } from './profile';

/** [Japanese, English]. One table keeps both languages complete by construction; every other language has a file in locales/. */
const T = {
  cornerT:['コーナーキック','Corner kick'],cornerD:['コーナーからのボールに合わせ、空いたコースを狙う・報酬なし','Meet the corner and pick the open lane · No rewards'],
  freeKickT:['フリーキック','Free kick'],freeKickChallengeT:['5本チャレンジ','5-kick challenge'],
  freeKickD:['コース・強さ・曲げを選び、助走後にタイミングを合わせて蹴ろう。','Choose aim, power and bend. Start the run-up, then time your shot.'],
  freeKickPower:['強さ','Power'],freeKickCurve:['曲げ','Bend'],freeKickShoot:['シュート','Shoot'],
  freeKickRelease:['緑色の範囲でシュート','Shoot in the green band'],freeKickWall:['壁に当たった','Hit the wall'],

  statsExport:['戦績をCSVに書き出す','Export records as CSV'],statsExportFailed:['CSVを書き出せませんでした。再試行してください。','Could not export CSV. Please try again.'],
  cardFormScope:['同じ選手・レベル・難易度の直近20本までのCPU戦を集計。','Up to 20 recent CPU kicks with this player, level and difficulty.'],
  rivalCoachScope:['同じ難易度の直近60本のCPU戦で、5本以上対戦した相手を集計。','Based on at least five attempts against this rival within the last 60 CPU kicks at this difficulty.'],
  signatureT:['得意キック','Signature kick'],
  cardTrial:['この選手で試す','Test this player'],cardTrialD:['現在のレベルで5本練習。編成・戦績・報酬は変わりません。','Five practice kicks at this level. No changes to squad, records or rewards.'],
  cardTrialMax:['MAXレベル試遊','MAX level preview'],cardTrialMaxD:['MAXの能力で5本練習。相手・難易度が同じなら通常試遊と同じ開始条件。所持レベル・編成・戦績・報酬は変わりません。','Five kicks at MAX. Same starting setups as the normal trial with the same opponent and difficulty. No changes to owned level, squad, records or rewards.'],
  dailyArchive:['過去のPK（練習）','Past PK (practice)'],dailyArchiveD:['過去の日付は同じ5本を練習できます。ベスト・連続日数・戦績は変わりません。','Past dates replay the same five kicks for practice. Best scores, streaks and records stay unchanged.'],
  practiceUnlimited:['無制限','Unlimited'],practiceSetComplete:['練習セット完了！','Practice set complete!'],
  baitDrillD:['誘いに反応しやすいCPUで練習。セーブではなく、相手が誘いに反応した回数を評価します。','Practice with a deliberately susceptible CPU. Count reactions to the feint, not saves.'],
  feintFormScope:['記録のあるCPU戦の直近20本（枠外も含む）。相手の最終判断であり、セーブ結果ではありません。','Up to 20 tracked CPU kicks, including misses. Shows final CPU decisions, not saves.'],
  rvFeintFirst:['最初に受け付けた誘い','First accepted feint'],rvFeintBaited:['誘いに反応','Reacted to the feint'],rvFeintPunish:['早いコミットへの対応','Countered the early commitment'],rvFeintPlan:['予定の狙い','Kept its planned shot'],

  ...CLUB,
  ...PROFILE,
  appName: ['ピケスタ', 'PK Stars'],
  loading: ['スタジアムを準備中', 'Preparing the stadium'], bootFailed: ['ゲームを起動できませんでした。再試行してください。', 'Could not start the game. Please try again.'], bootRetry: ['再試行', 'Retry'],
  stats: ['戦績', 'Records'], settings: ['設定', 'Settings'], back: ['戻る', 'Back'], close: ['閉じる', 'Close'], next: ['次へ', 'Next'], skip: ['スキップ', 'Skip'], start: ['キックオフ', 'Kick off'],
  shootout: ['PK対決', 'Shootout'], shooter: ['シューター', 'Shooter'], keeper: ['ゴールキーパー', 'Goalkeeper'], practice: ['練習', 'Practice'], tutorial: ['チュートリアル', 'Tutorial'], tutorialPick:['レッスンを選ぶ','Choose a lesson'],tutorialDemo:['お手本','Demo'],lessonProgress:['完了したレッスン：{n}/{m}','Lessons completed: {n}/{m}'],lessonComplete:['完了','Completed'],lessonNext:['次の未完了レッスン','Next unfinished lesson'],
  difficulty: ['難易度', 'Difficulty'], opponent: ['対戦相手', 'Opponent'], random: ['おまかせ', 'Surprise me'], scouting: ['攻略メモ', 'Scouting note'],
  opponentSearch:['名前・特徴・背番号で検索','Search name, style or number'],opponentSelected:['現在選択中','Selected opponent'],opponentMore:['さらに{n}人表示','Show {n} more'],albumMore:['さらに{n}人表示','Show {n} more'],
  scoutPractice:['この相手で練習','Practice this opponent'],scoutReturn:['対戦設定に戻る','Back to match setup'],
  scoutBase: ['基本傾向。試合状況や練習設定で変化します。', 'Base tendencies; vary with play and drill settings.'], scoutEarly: ['早く飛ぶ', 'Dive early'], scoutRead: ['読んで飛ぶ', 'Read and dive'], scoutLate: ['遅く飛ぶ', 'Dive late'], scoutHold: ['中央に残る', 'Stay central'],
  difficultyShootD:['CPUの情報反映遅延 {r}ms','CPU cue delay {r} ms'],
  difficultyKeepD:['身体のサイン 基準{l}ms前 ・ 基準球速 {s}km/h','Base body cue lead {l} ms · base ball speed {s} km/h'],
  difficultyBase:['100%速度時の基準値。選手・助走・蹴り方・練習設定で変化します。','Base values at 100% speed. Player, run-up, kick and drill settings can change them.'],
  beginner: ['初心者', 'Beginner'], amateur: ['アマチュア', 'Amateur'], pro: ['プロ', 'Pro'], world: ['ワールドクラス', 'World class'], legend: ['レジェンド', 'Legend'],
  you: ['あなた', 'You'], cpu: ['CPU', 'CPU'], kickN: ['{n}本目', 'Kick {n}'], sudden: ['サドンデス', 'Sudden death'], win: ['決めれば勝ち', 'Score to win'], must: ['外せば負け', 'Miss and it’s over'], saveWin: ['止めれば勝ち', 'Save to win'], saveMust: ['止めなければ負け', 'Save or lose'],
  roleShoot: ['あなたが蹴る', 'You shoot'], roleKeep: ['あなたが守る', 'You keep goal'],
  noGoalKicks: ['失点なし', 'No-goal kicks'], kickNoGoal: ['ノーゴール', 'No goal'], kickNotSaved: ['セーブなし', 'Not saved'], kickPending: ['未実施', 'Not taken'],
  goal: ['ゴール', 'Goal'], saved: ['セーブ', 'Saved'], post: ['ポスト', 'Off the post'], miss: ['枠外', 'Off target'],
  hShootStartTouch: ['ボールからゴールへスワイプ', 'Swipe from the ball to the goal'], hShootStartMouse: ['ボールからゴールへドラッグ', 'Drag from the ball to the goal'], hShootStartKeyboard: ['Spaceで助走開始（1〜7で蹴り方）', 'Space starts the run-up (1–7 kick)'], hShootStartGamepad: ['Aで助走開始（LB・RBで蹴り方）', 'A starts the run-up (LB/RB kick)'],
  hShootTouch: ['キーパーが動いたら、逆へスワイプ', 'Watch the keeper move, then swipe the other way'], hShootMouse: ['キーパーが動いたら、逆へドラッグ', 'Watch the keeper move, then drag the other way'],
  hShootKeyboard: ['キーパーが動いたら、逆の矢印＋Space（長く押すほど強い）', 'When the keeper moves: opposite arrow + Space (hold for power)'], hShootGamepad: ['キーパーが動いたら、逆へスティック／十字キー＋A（長く押すほど強い）', 'When the keeper moves: stick or D-pad the other way + A (hold for power)'],
  hKeepTouch: ['蹴る瞬間に、飛びたい方向へスワイプ', 'Swipe the way you want to dive as they strike'], hKeepMouse: ['蹴る瞬間に、飛びたい位置をクリック', 'Click where you want to dive as they strike'], hKeepKeyboard: ['矢印＋Space、または Q W E A S D で飛ぶ', 'Arrows + Space, or Q W E A S D to dive'], hKeepGamepad: ['スティック／十字キー＋Aで飛ぶ', 'Stick or D-pad + A to dive'],
  perfect: ['ぎりぎりまで見た', 'Waited for the keeper'], early: ['早めに決めた', 'Decided early'], late: ['スワイプが遅れた', 'Swiped late'], reaction: ['反応 {n}ms', 'Reaction {n} ms'], timing: ['タイミング {n}ms', 'Timing {n} ms'], speed: ['{n}km/h', '{n} km/h'], replay: ['リプレイ', 'Replay'], tapSkip: ['タップでスキップ', 'Tap to skip'],
  trueTell: ['嘘のない合図', 'The true sign'], pause: ['ポーズ', 'Paused'], padLostPause:['コントローラーの接続が切れました。再接続するか、別の操作方法で再開できます。','Controller disconnected. Reconnect it or resume with other controls.'], graphicsWaiting:['3D表示が一時停止しました。復旧を待っています。','3D graphics interrupted. Waiting for recovery.'], graphicsRestored:['3D表示が復旧しました。準備ができたら再開してください。','3D graphics restored. Resume when ready.'], graphicsOnline:['3D表示が一時停止しました。オンライン対戦は継続しています。','3D graphics interrupted. The online match continues.'], graphicsReload:['ゲームを再読み込み（現在の試合は終了）','Reload game (ends current match)'], resume: ['再開', 'Resume'], restart: ['最初から', 'Restart'], quit: ['タイトルへ', 'Quit to title'],
  won: ['勝利', 'You win'], lost: ['敗北', 'You lose'], finished: ['結果', 'Result'], again: ['もう一度', 'Play again'], rematchSame: ['同じ相手で再戦','Rematch same opponents'], rematchPrevious: ['前回 {n}/{m}','Previous {n}/{m}'], goals: ['ゴール', 'Goals'], saves: ['セーブ', 'Saves'], avgReaction: ['平均反応', 'Avg. reaction'], avgTiming: ['決めてから蹴るまで', 'Decision to strike'], best: ['最長連続', 'Best streak'], practicePersonalBest: ['同条件・初見連続ベスト：{n}', 'Fresh-kick best (same drill): {n}'],
  practiceGameClockD: ['反応・リリースの時間はゲーム内の時計で計測します。同じ速度で比較しましょう。','Reaction and release times use the game clock. Compare at the same pace.'],
  practiceSummaryT:['練習結果','Practice summary'],finishPractice:['練習を終える','Finish drill'],practiceSummaryD:['完了したキックだけを集計。繰り返し・速度変更を含む練習全体の記録で、対戦戦績には加算されません。表示速度は最後の設定です。','Completed kicks only, including retries and pace changes. These session stats do not count toward match records. The shown pace is the final setting.'],
  practiceResume:['前回の練習設定でもう一度','Repeat last drill'],
  practiceHistoryT:['練習の自己ベスト','Practice personal bests'], practiceHistoryD:['同じ条件での自己ベストを振り返り、もう一度挑戦できます。','Review your bests and try the same drills again.'],practiceHistoryRetry:['この条件で挑戦','Try this drill'],practiceHistoryChanged:['選手編成・利き足・スロー設定を記録時の条件に合わせてください。','Match your recorded lineup, kicking foot and slow-motion settings to retry.'],practiceHistoryMore:['もっと見る','Show more'],
  rate: ['成功率', 'Success rate'], kicks: ['本数', 'Kicks'], bestReaction: ['最速反応', 'Fastest reaction'], byDifficulty: ['難易度別', 'By difficulty'], zonesShoot: ['シュートのコース', 'Where you shoot'], zonesKeep: ['セーブのコース', 'Where you save'], recent: ['直近20本', 'Last 20 kicks'],
  formAdviceUp:['直近20本の2区間とも好成績。次の難易度に挑戦してみよう。','Both recent 10-kick windows were strong. Try the next difficulty.'],formAdviceDown:['直近20本の2区間とも苦戦しています。ひとつ下の難易度で感覚をつかもう。','Both recent 10-kick windows were difficult. Try one level lower to find your rhythm.'],formTryLevel:['{d}で5本に挑戦','Try 5 kicks on {d}'],
  formPrior: ['その前の10本', 'Previous 10'], formLatest: ['直近10本', 'Latest 10'], formScope: ['GKはセーブと失点のみ集計', 'Goalkeeper: saves and goals conceded only'], formCompare: ['20本で比較できます：{n}/20', 'Compare after 20 attempts: {n}/20'],
  noData: ['まだ記録がありません。1本蹴ってみましょう。', 'No records yet. Take your first kick.'], strong: ['得意: {z}', 'Strong: {z}'], weak: ['苦手: {z}', 'Weak: {z}'], needMore: ['各コース3本以上で、得意と苦手を表示します。', 'Strengths appear after three kicks in a zone.'],
  targetTourT:['6コースチャレンジ','Six-zone challenge'],targetTourD:['指定コースにゴールを決めると次へ進みます。全6コース制覇に挑戦！','Score in the marked zone to move on. Clear all six zones!'],targetTourComplete:['6コース制覇！','All six zones cleared!'],tourPersonalBest:['6コース最少試行：{n}本','Tour best: {n} kicks'],tourRecordIneligible:['やり直し・条件変更のため今回の周回は記録対象外です。','Retries, restarts or changed conditions exclude this lap from your record.'],
  targetDrillT: ['指定コース', 'Target area'], targetDrillFree: ['自由にシュート', 'Free shooting'], targetDrillD: ['目印の範囲にゴールを決めよう。実際のゴール通過位置で判定します。', 'Score in the marked area. Only the actual goal-line crossing counts.'],
  targetDrillAim: ['狙い：{z}', 'Target: {z}'], targetDrillHits: ['コース成功', 'Target hits'], targetDrillHit: ['指定コース成功！', 'Target hit!'], targetDrillMiss: ['指定コース未達', 'Target missed'],
  readDrillObjective: ['練習目標','Drill objective'], readDrillT: ['方向予測','Read the direction'], readDrillD: ['蹴られる前に左・中央・右を予測して動こう。セーブの成否ではなく、狙った方向の読みを評価します。','Commit left, centre or right before contact. Score the intended direction, not the save.'],
  readFormScope: ['記録対象の直近20本（CPU戦）。枠外も含め、シュート前に狙いを読めたかをセーブとは別に評価します。','Up to 20 tracked CPU kicks, including misses. Measures reading the intended direction before contact, separately from saves.'],
  readDrillHits: ['予測成功','Correct reads'], readDrillCorrect: ['予測成功！','Correct read!'], readDrillWrong: ['方向が違った','Wrong direction'], readDrillLate: ['キック後の反応','After contact'], readDrillNoCommit: ['ダイブ未入力','No committed dive'],
  suddenChallengeT: ['サドンデスチャレンジ','Sudden death challenge'], suddenChallengeD: ['1本ずつ · 決着まで · 報酬なし','One kick each · ties continue · no rewards'],
  releaseDrillD:['ゴールではなく基準のタイミング内の判断で成功を数えます。早い判断は戦術ですが、この練習ではタイミングを合わせましょう。','Score a release within the timing band, not the goal. An early choice can be tactical, but does not meet this drill objective.'],
  releaseWithin:['基準のタイミング内','Within timing band'],releaseFormScope:['記録対象の直近20本（CPU戦）。早い判断は戦術であり、それだけで精度は低下しません。遅れによる精度低下とゴールの成否は別に集計します。','Up to 20 tracked CPU kicks. Choosing early can be tactical and does not itself reduce accuracy. Timing penalties and goals are counted separately.'],
  releaseReportT: ['リリース分析','Release timing'], releaseBefore: ['キックの{n}ms前','{n} ms before contact'], releaseIdeal: ['理想：キックの{n}ms前','Ideal: {n} ms before contact'],
  releaseLimit: ['精度低下の境界：理想より{n}ms後','Accuracy penalty starts {n} ms after ideal'], releasePenalty: ['タイミングによる精度低下','Timing accuracy penalty'], releaseNoPenalty: ['タイミングによる精度低下なし','No timing accuracy penalty'], releaseNoInput: ['リリース記録なし','No release recorded'],
  z0: ['左下', 'low left'], z1: ['中央下', 'low centre'], z2: ['右下', 'low right'], z3: ['左上', 'high left'], z4: ['中央上', 'high centre'], z5: ['右上', 'high right'], clear: ['記録を消去', 'Erase records'], clearFailed: ['戦績を削除できませんでした。元の記録を保持しています。','Could not delete records. The original records have been kept.'], clearSure: ['消去すると元に戻せません。もう一度押すと消去します。', 'This cannot be undone. Press again to erase.'],
  language: ['言語', 'Language'], auto: ['自動', 'Auto'], master: ['全体音量', 'Master volume'], crowd: ['歓声', 'Crowd'], sfx: ['効果音', 'Effects'], quality: ['画質', 'Graphics'], low: ['低', 'Low'], medium: ['中', 'Medium'], high: ['高', 'High'], foot: ['利き足', 'Kicking foot'], right: ['右', 'Right'], left: ['左', 'Left'],
  qualityFps: ['直近プレイ：{fps} FPS · 95%のフレームが{ms}ms以内','Recent gameplay: {fps} FPS · 95% of frames ≤{ms} ms'],
  qualitySuggest: ['直近の動作が重めです。{q}画質を試す','Recent play was slow · Try {q} graphics'],
  qualityNow: ['現在の画質: {q}', 'Current graphics: {q}'],
  qualityFallback: ['この端末ではHDR描画に対応していないため、低画質で動作しています。設定は変更されていません。', 'This device cannot render HDR, so low graphics are active. Your preference is unchanged.'],
  qualityPending: ['変更は再起動後に反映されます。', 'The change takes effect after restarting.'],
  qualityApply: ['再起動して適用', 'Restart to apply'],
  qualityBlocked: ['安全に再起動できませんでした。現在のプレイデータは維持しています。', 'Could not restart safely. Your current play data has been kept.'],
  qualitySafe: ['低画質で再試行', 'Try low graphics'],
  haptics: ['振動', 'Vibration'], shake: ['カメラの揺れ', 'Camera shake'], shakeAutoD: ['自動は端末の「動きを減らす」設定に合わせます。', 'Auto follows your device’s reduced motion preference.'], aid: ['蹴る直前のスロー', 'Slow motion before the kick'], on: ['オン', 'On'], off: ['オフ', 'Off'], sensitivity: ['操作感度', 'Sensitivity'], replays: ['リプレイ', 'Replays'], all: ['毎回', 'Always'], highlights: ['見せ場だけ', 'Highlights'],
  survivalT: ['連続ゴールチャレンジ', 'Goal streak challenge'], survivalD: ['1本外すまで · 最大100本 · 報酬なし', 'Until first non-goal · max 100 · no rewards'], survivalNewBest: ['自己ベスト更新！', 'New personal best!'], survivalKeeperT:['連続無失点チャレンジ','Clean-sheet streak challenge'], survivalKeeperD:['失点するまで · 最大100本 · 報酬なし','Until first goal conceded · max 100 · no rewards'],
  dailyChallenge: ['デイリーPKチャレンジ', 'Daily PK challenge'], dailyRules: ['5本勝負 · 相手固定 · 報酬なし', '5 kicks · fixed opponents · no rewards'], dailyBest: ['ベスト記録: {n}/5', 'Best score: {n}/5'], dailyKeeperRule: ['失点しなければ1点', 'One point for every goal prevented'],
  dailyResetIn: ['次のチャレンジまで {time}（時:分）', 'Next challenge in {time} (h:mm)'],
  dailyStreakNow: ['連続日数：{n}', 'Day streak: {n}'], dailyStreakBest: ['最長日数：{n}', 'Best streak: {n}'],
  dailyWeek: ['過去7日間', 'Last 7 days'], dailyWeekProgress: ['{n}/7日完了', '{n}/7 days completed'], dailyNotPlayed: ['未プレイ', 'Not played'],
  switchSoloRole:['役割変更：{role}','Switch to {role}'],
  practicePresets:['お気に入り練習','Saved drills'],presetLoad:['読み込む','Load'],presetReplace:['上書き','Replace'],
  role: ['役割', 'Role'], gameSpeed: ['速度', 'Speed'], marks: ['合図を表示', 'Show signs'], feints: ['フェイント', 'Feints'],
  offlineFilesReady:['オフライン起動用データを確認済み','Offline startup files ready'],offlineFilesPending:['オフライン起動用データをまだ確認できません。通信できる状態でお待ちください。','Offline startup files not ready. Stay connected for now.'],
  installT: ['ホーム画面に追加すると、オフラインでも遊べます。', 'Add to your home screen to play offline.'], install: ['追加', 'Install'], installIos: ['共有ボタンから「ホーム画面に追加」を選んでください。', 'Use Share, then “Add to Home Screen”.'],
  noGl: ['3D表示を開始できませんでした。ブラウザのハードウェアアクセラレーションを有効にするか、別のブラウザでお試しください。', '3D graphics could not start. Turn on hardware acceleration or try another browser.'], notSaved: ['一部の記録や設定を保存できなかった可能性があります。終了すると失われる場合があります。', 'Some records or settings may not have been saved and could be lost when closing.'],
  readCenter: ['中央', 'Centre'],
  first1: ['なぞった所へ飛ぶ', 'It goes where you draw'], first1b: ['ボールから、ゴールの狙った場所へスワイプ。', 'Swipe from the ball to a spot in the goal.'], first2b: ['蹴る足の反対、軸足が着いたら、途切れない緑の矢印の方向へスワイプ。', 'When the foot beside the ball lands, swipe the way the solid green arrows point.'],
  t1: ['軸足と腰を見る', 'Watch the plant foot and hips'], t1b: ['ボールの横に着く足のつま先と、腰の向き。この2つは、必ず蹴る方向を指します。', 'The toes of the foot beside the ball and the direction of the hips always point where the shot goes.'],
  t2: ['視線は嘘をつく', 'Eyes can lie'], t2b: ['途切れた赤い矢印が視線の誘い。信じるのは途切れない緑の矢印（腰と軸足）です。', 'The broken red arrow is misleading gaze. Trust the solid green arrows at the hips and plant foot.'],
  t3: ['読んで、飛ぶ', 'Read, then dive'], t3b: ['軸足が着いたら、途切れない緑の矢印の方向へ飛びましょう。早すぎると逆へ蹴られます。', 'When the plant foot lands, dive where the solid green arrows point. Too early, and they switch sides.'],
  t4: ['矢印なしで読む', 'Now without arrows'], t4b: ['同じ場所を見てください。つま先と腰です。', 'Look at the same places: toes and hips.'],
  t5: ['スワイプで蹴る', 'Swipe to shoot'], t5b: ['ボールからゴールの狙った場所へスワイプすると、走り出してそこへ蹴ります。走っているあいだにもう一度スワイプすれば、コースを変えられます。', 'Swipe from the ball to a spot in the goal: the run-up starts and the kick goes there. Swipe again while running to change your mind.'],
  t6: ['キーパーの本気を見抜く', 'Spot the real dive'], t6b: ['肩や腕だけの動きは誘い。腰が沈み、片足が外へ開いたら本物です。', 'Shoulders and arms alone are bait. When the hips drop and a foot turns out, it is real.'],
  t7: ['逆を突く', 'Send them the wrong way'], t7b: ['画面をタップして走り出し、ボールではなくキーパーを見ます。腰が沈んで片足が外へ開いたら、その逆へスワイプします。', 'Tap to start running and look at the keeper, not the ball. When the hips drop and a foot turns out, swipe to the other side.'],
  t9: ['スワイプの形で蹴り分ける', 'The shape is the kick'], t9b: ['描いた軌道がそのまま球になります。曲げれば曲がり、短く速くなら低い球、長くゆっくりならチップ。まっすぐ以外で蹴りましょう。', 'The ball follows the path you draw. Bend it to curl, short and quick stays low, long and gentle chips. Try anything but a plain straight swipe.'],
  t10: ['キーパーから誘う', 'Bait the shooter'], t10b: ['助走中に「誘う」を押すと、体を傾けて空振りさせられます。相手が乗れば、傾けた逆へ蹴ってきます。', 'Press a “Fake” button during the run-up. If the shooter falls for it, the ball goes to the other side.'],
  tKeysShoot: ['Spaceで助走開始。矢印で狙い、Spaceをもう一度押して離すと蹴ります。', 'Press Space to run. Aim with the arrows, then press and release Space again to shoot.'],
  tPadShoot: ['Aで助走開始。スティックで狙い、Aをもう一度押して離すと蹴ります。', 'Press A to run. Aim with the stick, then press and release A again to shoot.'],
  tOtherControls: ['キーボード：Space ／ コントローラー：A', 'Keyboard: Space · Controller: A'],
  tDifferentKick: ['インサイド以外の蹴り方で1本蹴ってみましょう。', 'Try a kick other than side-foot.'],
  hPlan: ['まだ狙うコースを変更できます', 'You can still change your aim'], hKeepEarly: ['まだ早い。蹴る瞬間にもう一度', 'Too early. Once more as they strike'],
  kicksHow: ['指の動きで蹴り方が変わります', 'Your swipe decides the kick'], lookHow: ['先にタップすると走り出すので、キーパーの動きを見てから蹴れます。助走中に画面の左右をタップすると、そちらを見て騙せます。', 'Tap to run first and swipe once the keeper moves. Tap the left or right of the screen while running to fake a look.'],
  hWatch: ['キーパーを見る', 'Watch the keeper'],
  g_inside: ['まっすぐ', 'Straight'], g_instep: ['すばやく', 'Fast'], g_curl: ['内へ曲げる', 'Bend in'], g_outside: ['外へ曲げる', 'Bend out'], g_knuckle: ['S字', 'S-shape'], g_low: ['下の隅へ速く', 'Fast and low'], g_panenka: ['中央へゆっくり', 'Slow, to the middle'],
  kicksT: ['蹴り方', 'Kicks'], fakeLeft: ['左へ誘う', 'Fake left'], fakeRight: ['右へ誘う', 'Fake right'],
  runUpMixed: ['毎回変える', 'Vary each kick'],
  runUpT: ['助走', 'Run-up'],
  runNormal: ['標準', 'Normal'], runStop: ['止まる', 'Stop'], runHop: ['跳ねる', 'Hop'], runShort: ['短い', 'Short'], runLong: ['長い', 'Long'],
  runNormalD: ['癖のない助走。', 'A plain run-up.'], runStopD: ['一度止まり、早く動くキーパーを釣り出す。球は少し弱い。', 'Halts to lure early divers. Slightly less pace.'], runHopD: ['宙で相手を見る時間ができる。精度が少し落ちる。', 'Buys time to watch the keeper. Slightly less accurate.'],
  runShortD: ['読む時間を与えない。球は少し弱い。', 'Gives no time to read you. Slightly less pace.'], runLongD: ['勢いが乗って速い。狙いは散らばりやすい。', 'More pace, less precision.'],
  form: ['フォーム', 'Form'], formHow: ['助走と蹴り方は選手ごとに決まっています', 'Each player has their own run-up and way of kicking.'],
  form_classic: ['王道', 'Classic'], form_sidewinder: ['回り込み', 'Sidewinder'], form_crane: ['鶴の構え', 'Crane'], form_robot: ['機械歩行', 'Clockwork'], form_spin: ['旋風', 'Whirlwind'],
  form_whip: ['むち打ち', 'Whiplash'], form_prayer: ['祈り', 'Prayer'], form_statue: ['仁王立ち', 'Power Stance'], form_sprint: ['全力疾走', 'Full Sprint'], form_straight: ['一直線', 'Straight Line'],
  form_bull: ['猛牛', 'Raging Bull'], form_leap: ['飛翔', 'Leap'], form_wings: ['大鷲', 'Eagle'], form_stutter: ['小刻み', 'Quick Feet'], form_freeze: ['急停止', 'Dead Stop'],
  form_emperor: ['王の歩み', 'Royal Walk'], form_drunk: ['千鳥足', 'Stagger'], form_skip: ['スキップ', 'Skip'], form_floater: ['空中散歩', 'Air Walk'], form_dancer: ['舞', 'Dancer'],
  form_bouncer: ['弾むつま先', 'Bouncer'], form_oneStep: ['ワンステップ', 'One Step'], form_ninja: ['忍び走り', 'Shadow Run'], form_iai: ['居合', 'Quick Draw Blade'], form_toePoke: ['つま先突き', 'Toe Poke'],
  form_gunslinger: ['早撃ち', 'Gunslinger'], form_rabona: ['ラボーナ', 'Rabona'], form_backheel: ['ヒールキック', 'Backheel'], form_divingHeader:['ダイビングヘッド','Diving header'],
  k_inside: ['インサイド', 'Side-foot'], k_instep: ['強打', 'Power'], k_curl: ['巻く', 'Curl'], k_outside: ['アウト', 'Outside'], k_knuckle: ['無回転', 'Knuckle'], k_low: ['地を這う', 'Low drive'], k_panenka: ['チップ', 'Chip'],
  k_insideD: ['いちばん正確。速さは控えめ。', 'The most accurate, at a modest pace.'], k_instepD: ['止めにくい速さ。狙いは大きく散らばる。', 'Too fast to stop, but it sprays widely.'], k_curlD: ['途中で曲がり、伸ばした手を避けて隅へ。', 'Bends late, around the glove and into the corner.'],
  k_outsideD: ['腰に出にくく読まれにくい。精度は落ちる。', 'Your hips give little away. Less accurate.'], k_knuckleD: ['空中で揺れ、つかめない。狙いは散らばりやすい。', 'Wobbles and cannot be held. Harder to place.'], k_lowD: ['高さは選べない。手の下を抜ける速い球。', 'Always along the grass, fast, under the gloves.'],
  k_panenkaD: ['真ん中へふわり。残る相手と、二度目には弱い。', 'Floats down the middle. Bad against keepers who stay, or twice in a row.'],
  ambience: ['時間帯と天気', 'Time and weather'], day: ['昼', 'Day'], dusk: ['夕方', 'Dusk'], night: ['夜', 'Night'], rain: ['雨', 'Rain'], anyKick: ['おまかせ', 'Any'],
  byKick: ['蹴り方別', 'By kick'], byKickFaced: ['受けた蹴り方別', 'By kick faced'], proShoot: ['プロの得点率は{n}%（実際のPK1026本の集計）', 'Professionals score {n}% (1026 real penalties)'], proKeep: ['プロのセーブ率は{n}%（実際のPK1026本の集計）', 'Professionals save {n}% (1026 real penalties)'],
  source: ['集計元: StatsBomb Open Data', 'Source: StatsBomb Open Data'],
  t8: ['本番の一本', 'One for real'], t8b: ['補助なし、通常の速さ。決めてみましょう。', 'No help, full speed. Score it.'], tryAgain: ['もう一度挑戦', 'Try again'], tutDone: ['準備完了。相手の体を読みましょう。', 'You are ready. Read their body.'],
} as const satisfies Record<string, readonly [string, string]>;
export type Key = keyof typeof T;

/** Every language of the game, under its own name, in the order they are offered. */
export const LANGUAGES = {
  ja: '日本語', en: 'English', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', ko: '한국어',
  es: 'Español', pt: 'Português', fr: 'Français', de: 'Deutsch', it: 'Italiano', nl: 'Nederlands',
  sv: 'Svenska', da: 'Dansk', nb: 'Norsk', fi: 'Suomi',
  pl: 'Polski', cs: 'Čeština', hu: 'Magyar', ro: 'Română', el: 'Ελληνικά', ru: 'Русский', uk: 'Українська', tr: 'Türkçe',
  ar: 'العربية', he: 'עברית', fa: 'فارسی', hi: 'हिन्दी', bn: 'বাংলা', th: 'ไทย', vi: 'Tiếng Việt', id: 'Bahasa Indonesia', ms: 'Bahasa Melayu',
} as const;
export type Lang = keyof typeof LANGUAGES;
export const LANGS = Object.keys(LANGUAGES) as readonly Lang[];
/** Written right to left. Only the text turns around: the pitch, the goal and the buttons keep their sides. */
export const RTL: readonly Lang[] = ['ar', 'he', 'fa'];

export const REASONS: Readonly<Record<ReasonCode, readonly [string, string]>> = {
  wrongFooted: ['キーパーの逆を突いた', 'You sent the keeper the wrong way'], beatHim: ['読まれても届かない完璧な一撃', 'Read, but too good to reach'], calmFinish: ['落ち着いて流し込んだ', 'A calm finish'],
  releasedEarly: ['早く決めたので、体を読まれた', 'You decided early and your body gave it away'], releasedLate: ['スワイプが遅れ、当たりがぶれた', 'The swipe came too late and you mishit it'], noRelease: ['スワイプが間に合わなかった', 'No swipe before the strike'],
  overpowered: ['スワイプが長すぎて、枠を越えた', 'The swipe was too long: over the bar'], tooWeak: ['スワイプが遅く、球に追いつかれた', 'A slow swipe: the keeper caught up'],
  keeperRead: ['キーパーに読み勝たれた。動くまで待ってみよう', 'The keeper guessed right. Wait until they move'], tooCentral: ['コースが甘かった。もっと隅へ', 'Too central. Go for the corner'], frame: ['狙いが枠に近すぎた', 'Aimed too close to the frame'],
  baited: ['誘いに乗せて、読み通りに止めた', 'They fell for your fake, and you were waiting'], legSave: ['足に当てて止めた', 'Kept out with the legs'], fingertips: ['指先で触った。見事な一本', 'A fingertip save'],
  goodRead: ['腰と軸足を読み切った', 'You read the hips and plant foot'], greatReflex: ['読みを通した', 'Your hunch paid off'], divedEarly: ['先に動いて、逆へ蹴られた', 'You moved first and they went the other way'], fooled: ['視線に釣られた。信じるのは腰と軸足', 'Fooled by the eyes. Trust hips and plant foot'],
  wrongWay: ['逆だった。軸足のつま先を見よう', 'Wrong way. Watch the toes of the plant foot'], tooLate: ['方向は正解。あと少し早く', 'Right side, slightly late'], justShort: ['方向は正解。高さと距離があと少し', 'Right side, just out of reach'], stayed: ['動けなかった。軸足が着いたら飛ぼう', 'You stayed. Go when the plant foot lands'], theyMissed: ['重圧に負けて、相手が外した', 'They cracked under pressure'],
};

/** What a file in locales/ holds. */
export interface Locale {
  ui: Readonly<Record<Key, string>>;
  reasons: Readonly<Record<ReasonCode, string>>;
  /** by player id: name, tag, note, hint */
  cards: Readonly<Record<string, readonly [string, string, string, string]>>;
}
const files = import.meta.glob<Locale>('./locales/*.json', { import: 'default' });
const loaded = new Map<Lang, Locale>();
/** Fetch the texts of a language. Until they have arrived, English is shown. */
export async function loadLang(lang: Lang): Promise<void> {
  const file = files[`./locales/${lang}.json`];
  if (file && !loaded.has(lang)) loaded.set(lang, await file());
}

/** Old or regional codes that devices report for a language the game has. */
const ALIASES: Readonly<Record<string, string>> = { no: 'nb', nn: 'nb', iw: 'he', in: 'id' };
/** The first language on the device's list that the game speaks, else English. */
export function detectLang(list: readonly string[]): Lang {
  for (const tag of list) {
    const parts = tag.toLowerCase().split(/[-_]/), base = parts[0]!;
    if (base === 'zh') return parts.includes('hant') || (!parts.includes('hans') && parts.some((p) => p === 'tw' || p === 'hk' || p === 'mo')) ? 'zh-Hant' : 'zh-Hans';
    const code = ALIASES[base] ?? base, hit = LANGS.find((l) => l === code);
    if (hit) return hit;
  }
  return 'en';
}

const fill = (s: string, p?: Readonly<Record<string, string | number>>): string => (p ? s.replace(/\{(\w+)\}/g, (m, k: string) => String(p[k] ?? m)) : s);
export const translate = (lang: Lang, key: Key, p?: Readonly<Record<string, string | number>>): string =>
  fill(lang === 'ja' ? T[key][0] : (loaded.get(lang)?.ui[key] ?? T[key][1]), p);
export const reasonText = (lang: Lang, r: ReasonCode): string => (lang === 'ja' ? REASONS[r][0] : (loaded.get(lang)?.reasons[r] ?? REASONS[r][1]));

const FIELDS = ['name', 'tag', 'note', 'hint'] as const;
/** One of the texts of a player: the name, the line under it, the story or the scouting hint. */
export function cardText(lang: Lang, p: { id: string } & Readonly<Record<(typeof FIELDS)[number], Text>>, field: (typeof FIELDS)[number]): string {
  if (lang === 'ja' || lang === 'en') return p[field][lang];
  return loaded.get(lang)?.cards[p.id]?.[FIELDS.indexOf(field)] ?? p[field].en;
}
export const table = T;
