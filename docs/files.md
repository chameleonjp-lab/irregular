# フォルダと直し方

| 直したいもの | 見る所 |
| --- | --- |
| 台詞、ボタンなど画面に出る言葉 | `src/i18n/ja.js`（ほかの言語は `src/i18n/` の同じ鍵） |
| 物語の順番 | `src/story/`（opening 跳ね起きる・警報、wake 目覚め、ten 10体、boss ボス、memory 思い出す場面、ending 成績） |
| 1体目のチュートリアル | `src/story/teach.js` |
| 難易度（イージー・ノーマル・ハード） | `src/core/save.js` の `easy` `hard`、`src/battle/gun.js` の `autoAim` |
| 「スキップ」で飛ばせる場面 | `src/story/scene.js` の `passable` と `film` |
| 3回振り返って抜け出せる間 | `src/story/window.js`、`src/battle/turning.js` |
| 敵を倒すたびの文句、戦いの間のひとりごと | `src/story/quips.js` |
| 撃つ、当たる、体力、振り返り | `src/battle/` |
| 停電、余分な足音、奥の人影、心臓の音 | `src/story/dread.js` |
| 怪物の傷や体の形 | `src/actors/gore.js`（形）、`src/render/world.js` の `GORE`（皮や血の見え方） |
| 壁や床の印、血の跡 | `src/render/marks.js` |
| 1000回目からの血 | `src/render/blood.js`（床と壁）、`src/battle/gun.js` の `bleed`（返り血） |
| 何回目かで変わる所 | `src/core/save.js` の `gameNo` `knows` `worse` |
| 怪物とボスの動き | `src/actors/motion.js`（攻撃の型）、`mob.js`、`boss.js`、`aura.js`（ボスの火の粉と霧） |
| ボスの攻撃の順番と強さ | `src/story/boss.js` の `ATTACK` と `menu` |
| 字幕、ミッション、ハート、画面の切り替え | `src/ui/`（見た目は `css/style.css`） |
| 成績と、倒れた時の画像、Xへの投稿 | `src/ui/card.js`、`src/ui/share.js` |
| 警報と、倒れた時のエラーの乱れ | `src/ui/crash.js`（倒れる流れは `src/battle/damage.js` の `die`） |
| 公開する場所、ハッシュタグ | `src/config.js`。`index.html` の `og:` の行も同じ場所に合わせる |
| 廊下、光、画面の仕上げ | `src/render/world.js` |
| 曲と効果音を鳴らす、止まった音を戻す、音を読む順番 | `src/core/audio.js` |
| 読み込みの順番と % | `index.html` の `loading`、`src/boot.js`（題名の曲）、`src/core/net.js`、`src/main.js` |
| 始まりの動画。PCはいつも16:9、スマホとiPadは持っている向きに合わせる | `assets/video/`、`src/story/opening.js` の `tall` |
| 長押しや拡大など、端末の操作を止める | `src/ui/touch.js` |
| 画面の大きさに合わせた文字とボタン | `css/style.css` の `--px`（1px の大きさ）と `@media` |

`src/main.js` が全部を読み込んで動かします。複数のファイルから書きかえる物は `src/core/state.js` にまとめてあります。

`assets/` には、模型（models）、絵（textures）、音（sounds）、字（fonts）、動画（video）、画像（images）が入っています。同じ名前で上書きすると差し替わります。`tools/` はそれらを作り直す道具で、遊ぶだけなら使いません。`vendor/` は外部の部品です。

## 変えた後に必ずすること

`css/` `src/` `vendor/` `assets/` のどれかを変えたら、最後に `python tools/stamp.py` を実行します。ファイルの名前の後ろに、中身から作った印（`?v=…`）が付きます。中身が変わると印も変わるので、遊ぶ人の端末に残った古いファイルと、新しいファイルが混ざりません。忘れると、前の版の動きが残って見えることがあります。`--check` を付けると、付け忘れだけを調べます。

読み込みは、%の表示 → 題名の曲 → 始まりで使う音 → 絵 → ボスより先の音、の順です。曲と回線を取り合わないよう、残りのプログラムは `index.html` の `#rest` に入れておき、曲が届いた後に `src/boot.js` が読みます。

題名の曲は、音が許されている端末では、触れなくても流れます。多くの端末は、ページに触れるまで音を止めるので、その時は「開始」も含めて最初に触れた時に鳴ります（案内の文は出しません）。「開始」と「夢のつづきへ」は、読み終えるまで押せません。音が許されている端末では、曲が実際に鳴り始めるまで待ちます。

## 作り直す

Blender の Python 版 `bpy` 5.3.1、numpy、scipy、Pillow、soundfile、fontTools、pyopenjtalk-plus、pyworld、ffmpeg を使います。`IRR_SRC` で示したフォルダに、`ara`（npm の `ara3d-data` 1.4.0 にある assets）と `mpfb`（pip の `anny` 0.6.2 にある mpfb2）を置きます。`tools/` の中で実行します。

- 模型：`python models.py boss 出力先`（worker、crawler、riser、arms なども同じ）。できた `.glb` を `assets/models/` へ入れる
- 曲：`python music.py ../assets/sounds`。長さを変えたら `src/core/audio.js` の `LOOP` も直す
- 声と効果音：`python sound.py ../assets/sounds`
- ドットの字：`python fonts.py 書体の場所`。中国語・韓国語・ロシア語は使う字だけに絞ってあるので、言葉を変えたら必ず作り直す
- リンクを貼った時の画像：`node share_image.js`

## 言葉と翻訳

- 15言語：日本語、英語、スペイン語、ポルトガル語（ブラジル）、中国語（簡体字・繁体字）、韓国語、フランス語、ドイツ語、イタリア語、ロシア語、インドネシア語、トルコ語、ベトナム語、タイ語
- 日本語を直した時は、ほかの14言語の同じ鍵も直す。`{n}` などの印と `\n`（改行）は残す
- 警報の1行目には、その言語の題名の言葉を必ず入れる
- 改行は文節の切れ目だけでする。長い台詞は、読む長さに合わせて自動で分けて出す（`src/i18n/phrase.js`）
- 声は日本語だけ。ボスの字幕は声の長さに合わせて進む

## 文字の見せ方

- 機械の案内の字幕は、画面の真ん中より1行ぶん下。1000回目からは、主人公の言葉を画面のいちばん下に出す（999回目は、いちばん下から3行ぶん上。敵の体力の印に重ねない）。ボスの言葉は、ボスの腰の高さ。台詞を「」で囲まない
- ボスの台詞の「999回目」「1000回目」は、大きく赤く出す（`src/ui/caption.js` の `stress`）
- 機械の案内とミッションは、化けた字から正しい字へ直って出る。主人公の言葉は、体がエラーになっている間だけ化ける。ボスの言葉は化けない
- 警報の「イレギュラー発生！」は、読めるように出てから、写しが増え、途切れながら崩れていく（`src/ui/crash.js`）
- 「ゆれと点滅を弱くする」を選んだ時は、化けた字、ずれ、写しを出さない

## 別の場所に置く時

`.glb` を配れない置き場所では、`base64 -w0 assets/models/hall.glb > assets/models/hall.glb.txt` のように文字に変えて一緒に置くと、そちらを読みます。
