# マージ後の公開と確認

[ゲームの公開処理](https://github.com/chameleonjp-lab/irregular/actions/workflows/publish.yml) は main 更新時に起動する。先端がこのリポジトリの main に取り込まれた PR のマージコミットと一致する場合だけ [ホームの公開処理](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/workflows/irregular.yml) を main で呼び出す。ゲームのコードのチェックアウトや実行はしない。依頼先のリポジトリ、ワークフロー名、ブランチは固定し、公開対象はホーム側で独立して確認する。

## 初回の認証設定

標準の GITHUB_TOKEN は発行されたリポジトリに権限が限られる。即時起動用の認証情報は次の範囲に限定する。

1. [Fine-grained personal access token](https://github.com/settings/personal-access-tokens/new) でリソース所有者を chameleonjp-lab、対象を chameleonjp-home-pages 一つだけにする。Actions の Read and write と自動で付く Metadata の Read のみを許可し、有効期限を設定する。
2. [ゲーム側の Actions secrets](https://github.com/chameleonjp-lab/irregular/settings/secrets/actions/new) に IRREGULAR_HOME_ACTIONS として保存する。値はコード、実行ログ、PR、チャットに載せない。期限前に更新する。
3. ゲームの Actions で Publish Irregular after merge を main 指定で起動し、ホーム側の実行履歴と照合する。既に公開済みの版は再配信しない。

シークレット未設定時は注記を残し、ホーム側の定期実行を待つ。定期実行の予約間隔は5分だが、GitHub側の開始時刻は保証されない。失効・権限不足時は公開依頼の失敗がゲーム側に表示される。

## 検査と通知

ゲーム側は配信一覧のコミットと公開トップページの SHA-256 を確認する。約12分待っても確認できない場合は失敗にする。ホーム側の [#89](https://github.com/chameleonjp-lab/chameleonjp-home-pages/pull/89) ではさらに、同じ公開コミットの Pages ビルド、デプロイ、公開先の全ファイル照合の成功を確認する。ゲーム側が成功していても、他の素材を含めた最終判定にはホーム側の結果を使う。

エラーは失敗時に Actions の実行概要に表示される。メールやアプリでの受け取りは [GitHub の通知設定](https://github.com/settings/notifications) の Actions に従う。公開が遅い場合はまず [Pages](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/workflows/pages.yml) とホーム側の実行履歴を確認し、同じ版を重ねて起動しない。

## 経緯とテスト

#19 のマージ時に定期実行が遅れ、その後の公開前検査では未認証の API が利用上限に達した。[当時の失敗](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/runs/51434098361) の後、認証と一時障害時の再試行を整備し、[本番照合](https://github.com/chameleonjp-lab/chameleonjp-home-pages/actions/runs/51437965132/job/158948701418) に成功した。この変更は公開経路と検証のみで、ゲーム本体や配信対象は変更しない。

Python 3、PyYAML、Bash、jq がある環境で `python3 -B tests/publish.py` を実行する。GitHub への実通信は行わず、マージ判定、権限、シークレットの有無、起動エラー、古い配信一覧、古い公開ページを検査する。
