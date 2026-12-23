# イレギュラー｜PR #13 公開版の検証報告

[公開ページ](https://chameleonjp.com/irregular/) ・ [PR #13](https://github.com/chameleonjp-lab/irregular/pull/13) ・ [対象コミット c507e512](https://github.com/chameleonjp-lab/irregular/commit/c507e512940db9ab5f4142468f1562ab9a8a1d84) ・ [公開前の検査](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/runs/51266963014) ・ [公開後の照合](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/runs/51267052080/job/158363789814)

全体を対象にした検証で15件を再現し、別に4件の確認事項を特定しました。最初に直す候補は、記録の混在、ボス戦への意図しない遷移、クリア操作の停止、起動エラーの未表示です。

PR #13までの公開版全体を対象にしたため、以前から存在する課題も含みます。公開先のファイルを照合し、動作試験は同じコードのローカル環境で行いました。テスト中にゲームソース、公開の設定、実際のユーザーの保存データは変更していません。

P1は進行停止や記録の破損につながるため最優先。P2はプレイや共有、運用への影響があるもの。P3は操作性や例外時の改善点です。「再現」には失敗条件を意図的に作った試験を含みます。「要確認」は不具合と断定する前に実機・仕様・運用の確認が必要です。

> **修正前の記録です。** 現在の方針と再検証結果は[対応表](README.md)を参照してください。特に05の停止案は撤回し、移動と敵の出現を維持しました。「記録」欄のファイル名は当時の試験識別子です。今回のPRには比較に必要な観測値を[抜粋して掲載](measurements.json)しています。

## 優先順位

| 番号 | 優先度 | 判定 | 領域 | 課題 |
|---|---|---|---|---|
| 01 | P1 | 再現 | セーブ | 新しく開始すると以前の進行とゼロの成績が混ざる |
| 02 | P1 | 再現 | 進行 | ボス戦の再開待ちに「開始」を押すと古い処理が割り込む |
| 03 | P1 | 再現 | クリア | 結果画像の背景待ちで終了操作が全て消える |
| 04 | P1 | 再現 | 起動 | WebGLか必須スクリプトが使えないと読み込み表示から進まない |
| 05 | P2 | 再現 | 戦闘 | 1000回目の完全停電中に移動と敵の出現が続く |
| 06 | P2 | 再現 | 描画 | 戦闘開始後も長い消灯パターンが残る |
| 07 | P2 | 再現 | タッチ | 「進む」がキャンセルされても自動歩行に切り替わる |
| 08 | P2 | 再現 | 共有 | 端末共有の失敗後にXへの代替経路がない |
| 09 | P2 | 再現 | 共有 | ポップアップを拒否したPCで「投稿画面に貼り付け」と出る |
| 10 | P2 | 再現 | 保存データ | 範囲外のチェックポイントで復帰を繰り返し失敗する |
| 11 | P2 | 再現 | 長時間プレイ | 弾痕を描いた後にリトライを繰り返すと描画資源が増える |
| 12 | P3 | 再現 | 入力 | 右ボタンでも連射される |
| 13 | P3 | 再現 | 一時停止 | 初回の導入映像中に一時停止できない |
| 14 | P3 | 再現 | 保存データ | 別タブなどで記録を消すと再開ボタンが無反応になる |
| 15 | P3 | 再現 | 表示 | 小型端末の横向きで画像保存などが初期表示外に出る |
| 16 | P2 | 要確認 | 公開運用 | 定期公開の実行記録が確認できない |
| 17 | P2 | 要確認 | Xアプリ | 一部のXアプリ内ブラウザを識別できない |
| 18 | P3 | 要確認 | 戦闘 | 床から出る敵だけ2撃目以降も横位置が変わらない |
| 19 | P3 | 要確認 | 脱出条件 | 右矢印の長押し1回で振り返りが3回成立する |

## 01　新しく開始すると以前の進行とゼロの成績が混ざる

**P1　再現　セーブ**

- **再現条件**　1001回目の6体撃破後、死亡2・被弾3・射撃4の記録を用意。「開始」直後の動画中に中断しホームへ戻る。
- **結果**　古い「7体目から」が選べるのに成績は全て0。進行を残したまま成績だけを消せてしまう。テストでは中断関数を呼び出した。
- **合格条件**　新規開始を確定した時点で進行と成績を一緒に更新する。動画中に再読み込みしても新旧の記録が混在しない。
- **該当箇所**　[src/main.js 39–48](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/main.js#L39-L48) ・ [src/story/wake.js 14–22](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/wake.js#L14-L22) ・ [src/core/record.js 17–20](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/record.js#L17-L20)
- **記録**　state.json / newgame

## 02　ボス戦の再開待ちに「開始」を押すと古い処理が割り込む

**P1　再現　進行**

- **再現条件**　1000回目のボスをセーブ。後半音声の完了を遅延させて「夢のつづきへ」→「開始」の順に押し、待ちを解除。
- **結果**　新規の導入動画から999回目のボス戦に飛び、セーブも999回目のボスに変わった。音声待ちは最長4秒。
- **合格条件**　遷移を一つに限定し、待機後に同じゲームかを確認する。連打や逆順入力でも最後に確定した一つの進行だけが保存される。
- **該当箇所**　[src/main.js 39–63](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/main.js#L39-L63) ・ [src/story/start.js 45–65](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/start.js#L45-L65) ・ [src/story/boss.js 189–198](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/boss.js#L189-L198)
- **記録**　edges.json / pendingBoss

## 03　結果画像の背景待ちで終了操作が全て消える

**P1　再現　クリア**

- **再現条件**　クリア画面で card-bg.jpg の読み込みを保留し、成功も失敗も返さない。画像イベントを保留してテスト。
- **結果**　フォント待ち上限の4秒を超え、ゲーム時計をさらに30秒進めても、共有・再プレイ・ホームの3操作が非表示。進行保存は既に削除済み。画像エラーを返すと復帰した。
- **合格条件**　画像生成と画面操作を切り離し、再プレイとホームは先に表示。背景が返らなくても時間制限後に代替画像または文章で共有できる。
- **該当箇所**　[src/ui/card.js 68–88](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/card.js#L68-L88) ・ [src/story/ending.js 24–29](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/ending.js#L24-L29) ・ [src/story/opening.js 151–157](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/opening.js#L151-L157) ・ [css/style.css 1766–1774](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/css/style.css#L1766-L1774)
- **記録**　edges.json / hungCard, recoveredCard

## 04　WebGLか必須スクリプトが使えないと読み込み表示から進まない

**P1　再現　起動**

- **再現条件**　WebGLコンテキスト作成を失敗させる。別の試行では src/actors/mob.js のみ HTTP 503 にする。
- **結果**　どちらも通信が落ち着いた後に「読み込み中 22%」と無効な開始ボタンが残る。初期化の途中で失敗表示の処理まで到達していない。22%はこの環境の測定値。
- **合格条件**　描画非対応と通信失敗を起動の最初から検出し、前者には対応環境の説明、後者には再試行を表示する。
- **該当箇所**　[src/core/state.js 15–16](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/state.js#L15-L16) ・ [src/render/world.js 170–182](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/render/world.js#L170-L182) ・ [src/main.js 85–90](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/main.js#L85-L90) ・ [src/boot.js 51–53](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/boot.js#L51-L53)
- **記録**　faults.json / webgl-off, runtime-503

## 05　1000回目の完全停電中に移動と敵の出現が続く

**P2　再現　戦闘**

- **再現条件**　6体撃破の記録から再開。人影は既出とし、進むキーを押し続ける。画面全体が暗転した区間を抽出。対照の999回目は自動歩行。
- **結果**　完全暗転中の2.6秒で位置が11.609から16.300へ約4.7m動き、活動中の敵が0体から1体になった。被弾は観測していない。他の2周では位置は固定。
- **合格条件**　完全停電時だけは1000回目の移動許可より停止を優先し、復電まで敵の出現も保留する。通常の短い消灯とは別に試験する。
- **該当箇所**　[src/core/loop.js 50–56](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/loop.js#L50-L56) ・ [src/story/dread.js 251–280](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/dread.js#L251-L280) ・ [src/story/ten.js 158–187](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/ten.js#L158-L187) ・ [docs/game.md 72](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/docs/game.md#L72)
- **記録**　combat.json / 1, 2, 3

## 06　戦闘開始後も長い消灯パターンが残る

**P2　再現　描画**

- **再現条件**　1000回目に奥から消える演出を開始し、演出中に敵の登場処理を呼ぶ。通常の移動でも発生する頻度は未測定。
- **結果**　戦闘開始後も5区画の明るさ倍率は 1・1・1・1・0。戦闘中の短い一斉消灯に切り替わらない。7回の移動試行では自然発生せず、境界条件を作って再現。
- **合格条件**　敵の登場とボス戦突入時に実行中の長い演出も終了させるか短い型に切り替える。急な明滅を増やさないことも確認する。
- **該当箇所**　[src/story/dread.js 95–131](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/dread.js#L95-L131)
- **記録**　regress.json / cross, lighting.json / captures, combat.json / transition

## 07　「進む」がキャンセルされても自動歩行に切り替わる

**P2　再現　タッチ**

- **再現条件**　1000回目で「進む」を押し、230ms未満で pointercancel を送る。別試行で2本目の指だけを離す。
- **結果**　キャンセル後も自動歩行が有効でロック表示が残った。2本指でも先に離した指の操作で自動歩行になった。
- **合格条件**　押し始めた指のIDを追跡し、正規の短いタップだけで自動化する。キャンセル・キャプチャ喪失では停止する。
- **該当箇所**　[src/core/input.js 59–79](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/input.js#L59-L79)
- **記録**　state.json / cancel, regress.json / twotouch

## 08　端末共有の失敗後にXへの代替経路がない

**P2　再現　共有**

- **再現条件**　タッチ端末で画像共有の可否判定を成功させ、実行時には権限拒否を返す。クリップボード書き込みは使えない状態にする。
- **結果**　「共有できませんでした」と表示され、Xへの遷移なし。再タップでも同じ共有経路が選ばれる。利用者による取り消しは別条件で正常。
- **合格条件**　権限拒否の後に文章だけでXへ進むリンクと画像保存を提示する。利用者が自分でキャンセルしたときは自動遷移させない。
- **該当箇所**　[src/ui/share.js 70–105](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/share.js#L70-L105)
- **記録**　shares.json / True reject-noclip dead

## 09　ポップアップを拒否したPCで「投稿画面に貼り付け」と出る

**P2　再現　共有**

- **再現条件**　PCで画像コピーは成功、投稿画面を開く window.open は開けず null を返す状態を再現。
- **結果**　投稿画面が開いていないのに貼り付けを案内する。次のクリック用に内部状態が切り替わるが、押し直す説明がない。
- **合格条件**　失敗を検出したら「もう一度押してXを開く」と実際に使えるリンクを表示する。コピー結果とは分けて案内する。
- **該当箇所**　[src/ui/share.js 86–105](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/share.js#L86-L105)
- **記録**　shares.json / False blocked dead

## 10　範囲外のチェックポイントで復帰を繰り返し失敗する

**P2　再現　保存データ**

- **再現条件**　異常データを模し、10体ミッションで cp=10 の保存値を読み込む。有効値は0・3・6・9。
- **結果**　「11体目から」と表示。残りの敵配列が空になり、再開後にホームへ戻る。不正値が残り同じ復帰ボタンが出る。正常なプレイでこの保存値が生成されることは確認していない。
- **合格条件**　段階と周回とチェックポイントの組み合わせを読み込み時に検証し、不正なら安全な地点に戻すか再開できない旨を示す。
- **該当箇所**　[src/core/save.js 18–25](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/save.js#L18-L25) ・ [src/story/start.js 13–17](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/start.js#L13-L17) ・ [src/story/ten.js 104–112](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/ten.js#L104-L112)
- **記録**　state.json / badcp

## 11　弾痕を描いた後にリトライを繰り返すと描画資源が増える

**P2　再現　長時間プレイ**

- **再現条件**　同じ地点で壁の弾痕を6個生成し1回描画。ホーム復帰・同地点への再開を4回繰り返して描画器のジオメトリ数を採取。
- **結果**　各回で弾痕は6個なのに登録数が111→117→123→129と増えた。シーンから取り除く際に個別の形状・材質を破棄していない。端末のメモリ枯渇は未確認。
- **合格条件**　形状と材質を再利用または個別に解放し、共有テクスチャは維持。同じ試験を20回繰り返して増加が頭打ちになる。
- **該当箇所**　[src/battle/gun.js 55–79](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/battle/gun.js#L55-L79) ・ [src/story/scene.js 28–31](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/scene.js#L28-L31)
- **記録**　edges.json / renderer

## 12　右ボタンでも連射される

**P3　再現　入力**

- **再現条件**　PCの射撃可能な場面でマウス右ボタンの押下イベントを送り、ゲーム時計で1.2秒間保持する。
- **結果**　左ボタンを押さず射撃数が0から6に増え、弾数は12から6に減った。操作説明は左ボタンのみ。
- **合格条件**　発砲と銃の取得で主ボタンを判定する。右・中ボタンを押しても弾を消費しない。
- **該当箇所**　[src/core/input.js 13–27](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/input.js#L13-L27) ・ [docs/game.md 10](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/docs/game.md#L10)
- **記録**　edges.json / rightclick

## 13　初回の導入映像中に一時停止できない

**P3　再現　一時停止**

- **再現条件**　初回状態で「開始」し、導入映像中にEscを押して停止ボタンの表示も確認。
- **結果**　映像のまま。初回は早送りも一時停止も非表示。内部の一時停止処理を直接呼ぶと音声と映像は停止する。
- **合格条件**　初回の早送り禁止は保ち、映像でも一時停止と再開だけは使えるようにする。
- **該当箇所**　[src/core/input.js 95](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/core/input.js#L95) ・ [src/ui/pause.js 17–34](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/pause.js#L17-L34) ・ [css/style.css 1068–1070](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/css/style.css#L1068-L1070)
- **記録**　regress.json / firstVideo, paused

## 14　別タブなどで記録を消すと再開ボタンが無反応になる

**P3　再現　保存データ**

- **再現条件**　保存済みのホームを表示した後に、別タブでの脱出を模して進行用の保存キーを削除。「夢のつづきへ」を押す。
- **結果**　再開できないのにボタンが残る。押してもホームのままで説明がない。
- **合格条件**　再開時と保存の変更時にボタンを更新し、失効した記録を選んだときには説明を表示する。
- **該当箇所**　[src/main.js 50–55](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/main.js#L50-L55) ・ [src/story/start.js 13–17](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/start.js#L13-L17)
- **記録**　edges.json / staleResume

## 15　小型端末の横向きで画像保存などが初期表示外に出る

**P3　再現　表示**

- **再現条件**　568×320、640×360、667×331の横向き。再開・画像共有が使える状態でフランス語などにする。
- **結果**　750条件中61条件で調査対象の一部が下端を超えた。例として568×320の仏語クリア画面では保存リンク下端が476px。縦スクロールは設定済みで、操作不能とは判定していない。
- **合格条件**　小さい横画面では結果カードや余白を調整するか、下に続くことを示す。文字やタップ面積を縮めすぎない。
- **該当箇所**　[css/style.css 82–95](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/css/style.css#L82-L95) ・ [css/style.css 1810–1863](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/css/style.css#L1810-L1863) ・ [css/style.css 1936–1949](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/css/style.css#L1936-L1949)
- **記録**　layout.json / 568×320 fr ほか

## 16　定期公開の実行記録が確認できない

**P2　要確認　公開運用**

- **再現条件**　ホーム側の irregular.yml と実行履歴を照合。既定は main、設定は有効、毎時4分から5分刻み。
- **結果**　作成から約3時間36分の履歴5件は手動4件とpush 1件。定期実行0件でPR #13も手動起動で反映した。GitHub側の遅延や設定などの原因は未確定。
- **合格条件**　次のマージで手動起動なしに新しいコミットが公開されることを検証する。定期実行の遅延を監視し、必要ならマージを起点にする。
- **該当箇所**　[irregular.yml](https://github.com/chameleonjp-lab/chameleonjp-home-pages/blob/main/.github/workflows/irregular.yml) ・ [実行履歴](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/workflows/irregular.yml)
- **記録**　schedule.json, release.txt

## 17　一部のXアプリ内ブラウザを識別できない

**P2　要確認　Xアプリ**

- **再現条件**　同じ共有能力で識別情報を TwitterAndroid、XiOS、通常のモバイル表示かつ t.co 経由に変えて比較。
- **結果**　TwitterAndroidのみコピー経路に進み、他の2条件は端末共有を選んだ。実機の識別情報やXへの添付失敗の有無までは未確認。
- **合格条件**　実機のX内と外部ブラウザで確認する。識別できない場合も、共有失敗時に投稿リンクと画像保存を選べるようにする。
- **該当箇所**　[src/ui/share.js 13–14](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/share.js#L13-L14) ・ [src/ui/share.js 45–55](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/ui/share.js#L45-L55)
- **記録**　shares.json / twitter, xios, referrer

## 18　床から出る敵だけ2撃目以降も横位置が変わらない

**P3　要確認　戦闘**

- **再現条件**　5体目の床から出る敵を設定上の横位置0.1m、射程内の1.8mに置いて複数回攻撃させる。
- **結果**　5回の攻撃開始時の横位置がすべて横0.1m。床に固定された種類は中央寄せから除外されている。見た目の許容差は未定で、画面上の顔や爪の中心ずれとは別の測定。
- **合格条件**　固定種を例外にするか決める。全種を中央にそろえるなら出現位置か攻撃姿勢を調整し、縦横で見え方を確認する。
- **該当箇所**　[src/story/ten.js 88–102](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/ten.js#L88-L102) ・ [src/actors/mob.js 615–620](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/actors/mob.js#L615-L620) ・ [src/actors/mob.js 691](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/actors/mob.js#L691)
- **記録**　regress.json / rise, combat.json / attackUnits

## 19　右矢印の長押し1回で振り返りが3回成立する

**P3　要確認　脱出条件**

- **再現条件**　1001回目、最初の敵を倒した直後の保存地点から、右矢印を離さずゲーム時計で8秒進める。
- **結果**　キーを押し直さずに3回が計上され脱出が成立。仕様上「大きく1回動かすと1回」の解釈と、キーボードの連続入力を許す意図の確認が必要。
- **合格条件**　別々の入力が必要なら、キーを離してから次を計上する。長押し可なら操作案内とテストに明記する。
- **該当箇所**　[src/battle/turning.js 29–57](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/battle/turning.js#L29-L57) ・ [src/story/window.js 11–34](https://github.com/chameleonjp-lab/irregular/blob/c507e512940db9ab5f4142468f1562ab9a8a1d84/src/story/window.js#L11-L34)
- **記録**　state.json / holdRight

## 検証範囲と正常系

**公開と整合性**　PR #13 のマージ先 main と Pages の公開対象を照合。4件と49件の事前検査が成功。配信された190ファイルの内容を公開後のワークフローが確認し、手元でも同じ一覧とSHA-256を照合。（release.txt, manifest.json）

**全ファイルと素材**　配信JS 77本と素材生成用JS 1本の構文、相対import、キャッシュ用ハッシュ、Pythonツール10本の構文を確認。画像12枚をデコードし、3Dモデル6本のヘッダー・構造、音声80本と縦横の動画2本の形式・長さを確認。素材の再生成は対象外。（static.json）

**初回と再訪**　初回ホームで2リンクが隠れ、再訪時またはゲームから戻った後は表示。WebKit 27.2のタッチ端末設定で、音声未開始でも開始可能。タップ後に音声処理が動作し動画の再生位置が進んだ。WebGL不可・必須JS障害は04。（webkit.json, regress.json, faults.json）

**物語と脱出**　Chromiumのゲーム時計を手動で進めた。999回目で勝利し1000回目へ自動移行。勝利後に「始めからコンティニュー」を選択。1001回目で振り返らず再戦して再周回し、次の1001回目で3回振り返り、脱出・結果・再プレイで999回目への復帰まで到達。（story.json）

**射撃とボス**　照準を敵の頭に合わせ、通常の発砲関数で3周の各11体を撃破。ボスは弱点命中関数を直接呼んで4部位ずつ計12部位を破壊。別試験で溜め弾を3発で破壊、弱点破壊時の回復、敗北数0〜6で残り弱点が4・4・4・3・2・1・1となることを確認。命中の難しさは未評価。（story.json, combat.json, state.json）

**敵と照明**　10通りの登場設定を検査し、10体目だけ登場・接近の速度係数が1.5。通常の蛍光灯の関数を12区画×300秒、60Hzで標本化。明るさ0.8をまたぐ変化は1秒当たり最大4回、軽減時0回。これは明暗の切り替わり数で、画面全体の閃光数や医学的安全性の判定ではない。（attacks.json, combat.json, lighting.json, regress.json）

**進行保存と成績**　各周の3・6・9体時の計9地点を通過。6体の記録から7体目に復帰。被弾直後の重複ダメージ抑止、死亡後の継続、1000回目の音声変化フラグを確認。通し試験の成績は射撃139・命中106で76%。再プレイで0に戻る。（state.json, story.json）

**操作と音声**　移動キー、振り返り、タッチ射撃、銃の再装填、フォーカス喪失、時間停止・再開、音量0、感度1.8、点滅軽減の保存と反映を確認。音声と保存領域が使えない条件でも起動し、動画から本編に移った。（state.json, regress.json, faults.json）

**言語と表示**　15言語で各185項目、欠落・空文字・置換引数の不一致なし。言語ファイル失敗時は日本語に戻った。10サイズ×15言語×ホーム・2種の継続・クリア・一時停止を測定。対象要素間の重なりと水平はみ出しなし。縦スクロールは15を参照。（static.json, layout.json, faults.json）

**結果とX共有**　死亡時とクリア時の1200×630 PNG・文章を検査。生成中のタップは発火しなかった。スマホのファイル共有とPCのコピー後遷移、拒否・取消・タイムアウトを模擬。実際の投稿や端末のクリップボード書き換えは行っていない。（shares.json, edges.json）

## 前提と限界

Chromium 156で内部のゲーム時計と照準・ボス弱点の命中処理を利用し、特定のセーブ、入力中断、通信失敗を再現しました。WebKit 27.2では起動から導入映像までを確認しました。実機のSafari・Android・Xアプリ、実際のX投稿、音の聞こえ方、難易度、全端末の性能、あらゆる乱数と操作の組み合わせは未確認です。
