# CommunityPlatform

[![Portfolio RC CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain) · [リポジトリ](https://github.com/KatheJin/community-platform) · [MIT ライセンス](LICENSE)

一つのアカウントで複数のコミュニティに参加できる掲示板です。あるコミュニティで管理者を務めていても、別のコミュニティでは一般メンバーとして扱われます。画面は日本語・英語・簡体字中国語に対応しています。投稿の言語はそのまま保持されます。

[English](README.md) · [API 仕様](docs/api/README.md) · [設計と面接用の解説](docs/portfolio/interview.md) · [検証記録](docs/portfolio/verification.md#original-ci)

<img src="docs/evidence/rc-mobile.jpg" width="310" alt="日本語のモバイル画面。スレッドの件名、タグ、返信数、更新日時が並ぶ">

## 手元で試す

Python 3.10 以上と Docker Compose v2 を用意し、リポジトリのルートで次のコマンドを実行してください。初回はイメージの取得とビルドにネットワーク接続が必要です。

```sh
python ops/portfolio/release.py start
```

ブラウザーで https://localhost:18541 を開きます。ローカル検証用の自己署名証明書が使われます。閲覧用デモには架空のコミュニティが三つあり、ログインせずにスレッドの閲覧やタグによる絞り込みができます。書き込みを試すには、別のデータベースを使う環境を `python ops/portfolio/release.py start --live --port 18542` で起動し、https://localhost:18542 でアカウントを作成してください。[運用手順](docs/portfolio/operations.md)

## 実装の見どころ

- Spring Boot と PostgreSQL によるモジュラーモノリスです。コミュニティと掲示板の権限をサーバー側で確認してから、投稿・通知・ブックマーク・検索結果を取得します。
- 招待、非公開コミュニティへの参加申請、所有権の移譲、通報・異議申し立てに対応しています。管理画面では処理待ちの件数と最近の投稿状況を確認できます。
- Markdown の編集・プレビュー、タブ内の下書き復元、コードブロックに対応しています。投稿本文をそのまま HTML として実行することはありません。
- 埋め込みの生成には任意のローカル CPU ランタイムを使います。モデルが停止しても掲示板を利用でき、検索はキーワード方式に切り替わります。
- Flyway のマイグレーション、実データベースを使った権限テスト、Playwright の操作試験、バックアップから別データベースへの復元を CI で検証します。

言語をまたぐ検索は実験段階です。長い中国語の検索文をうまく扱えない場合があり、関連記事に無関係な投稿が含まれることもあります。利用者数、本番稼働実績、公開デモの URL は掲載していません。RC のホーム画面は所有者が手元で確認しています。AI を用いて実装した範囲、所有者による旧版の手動確認、今回の自動試験を区別して記録しています。[検索評価](docs/semantic-search-report.zh-CN.md) · [リリース報告](docs/portfolio/release.zh-CN.md)
