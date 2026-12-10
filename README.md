# CommunityPlatform

[![Portfolio RC CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain) · [Live Demo](https://forum.rongqianjin.com) · [Repository](https://github.com/KatheJin/community-platform)

[日本語](#ja) · [English](#english)

<a name="ja"></a>

## 日本語

CommunityPlatform は、運営者の異なる複数のコミュニティを一つのアカウントで利用できる掲示板です。たとえば、あるコミュニティの管理者が、別のコミュニティでは一般メンバーとして参加できます。画面は日本語・英語・簡体字中国語に対応し、投稿は元の言語で表示します。

<img src="docs/evidence/rc-mobile.jpg" width="290" alt="日本語のモバイル版。スレッドの件名、タグ、返信数、更新時刻が並ぶ">

### 利用者と運営者にできること

| 利用場面 | 主な機能 |
| --- | --- |
| 関心のある話題を探す | 最近更新されたスレッド、タグによる絞り込み、全文検索、個人用ブックマーク |
| 議論に参加する | Markdown の編集とプレビュー、タブ内の下書き復元、返信と通知 |
| コミュニティを運営する | 招待と参加申請、所有権の移譲、独自ロール、掲示板単位の権限設定 |
| 通報に対応する | 投稿・コメントの審査、非表示措置、異議申し立ての再審査、操作履歴 |

<a name="ja-design"></a>

### 設計と技術選定

フロントエンドは React・TypeScript・Ant Design、バックエンドは Java 25・Spring Boot・Spring Security です。認証には同一オリジンのセッションと CSRF 対策を採用しました。会員管理、掲示板、モデレーション、検索は一つのアプリケーション内でモジュールを分け、JDBC で PostgreSQL 16 に接続します。

コミュニティをテナント境界とし、所属情報と掲示板の権限を照合してから、投稿の取得・件数集計・検索を行います。データベースでも複合外部キーを使い、別コミュニティの投稿を誤って参照する更新を防ぎます。所有権の移譲は一つのトランザクションで完結します。任意のローカル CPU エンコーダーは書き込みトランザクションの外で動作し、結果の保存前に投稿の版を再確認します。[設計判断](docs/adr/0011-portfolio-release.md) · [スキーマの変更履歴](backend/src/main/resources/db/migration)

### Architecture diagrams

```mermaid
flowchart TD
  Browser["React / TypeScript"] --> Proxy["NGINX · HTTPS"]
  Proxy --> API["Spring Boot · session / CSRF"]
  API --> DB["PostgreSQL · forum data, jobs, pgvector"]
  Worker["Index worker · Spring Boot"] --> DB
  Worker --> Encoder["Optional local ONNX encoder"]
```

```mermaid
erDiagram
  ACCOUNT ||--o{ MEMBERSHIP : joins
  COMMUNITY ||--o{ MEMBERSHIP : contains
  COMMUNITY ||--o{ BOARD : contains
  BOARD ||--o{ POST : contains
  POST ||--o{ REPLY : receives
  ACCOUNT ||--o{ BOOKMARK : saves
  POST ||--o{ BOOKMARK : references
```

<a name="ja-start"></a>

### 手元で試す

Python 3.10 以上と Docker Compose v2 を用意し、リポジトリのルートで実行します。初回はイメージを取得するためにネットワーク接続が必要です。

```sh
python ops/portfolio/release.py start
```

[閲覧用デモ](https://localhost:18541)には架空のコミュニティが三つ、スレッドと返信が各八件あります。ローカル検証用の自己署名証明書を使用します。投稿や権限変更を試す場合は、`python ops/portfolio/release.py start --live --port 18542` で別の空の環境を起動し、[書き込み用サイト](https://localhost:18542)でアカウントを作成してください。[起動・停止と復元](docs/portfolio/operations.md) · [API 仕様](docs/api/README.md)

### 検証結果・制約・今後の課題

開発時の RC では Java のテスト 29 件、フロントエンドのテスト 19 件、ブラウザー試験はモデル無効時 10 件・有効時 2 件が通過しました。バックアップから別のデータベースに復元し、18 テーブルの内容も照合しました。RC のホーム画面は所有者が手元で確認しています。開発には AI を利用しました。[検証記録](docs/portfolio/verification.md) · [このリポジトリの CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain)

言語をまたぐ検索と関連記事の推薦は実験段階です。長い中国語の検索文で該当する投稿を取りこぼしたり、無関係な記事を推薦したりする場合があります。今後の課題は、複数言語の話者による関連度評価、ホーム画面以外の手動操作検証、遠隔地へのバックアップと継続監視です。[公開デモの実機検証](docs/lightsail-acceptance.zh-CN.md) · [検索実験と失敗例](docs/semantic-search-report.zh-CN.md) · [画面の比較](docs/portfolio/visual-review.md)

## English

CommunityPlatform is a multi-tenant discussion forum for independently governed communities. A user can moderate one board, participate in another community as a member and browse public discussions as a guest. English, Japanese and Simplified Chinese interfaces share the same API and preserve the original language of posts.

![Desktop discussion feed with community navigation, tags, reply counts and activity times](docs/evidence/rc-desktop.jpg)

### Core features

- Discover communities, browse recent activity, filter by tag and save discussions. Compose in Markdown with a preview and a tab-local draft, then follow replies through notifications.
- Manage invitations, join requests, ownership transfers, custom roles and board-level grants. Moderators can review reports, record decisions and route appeals to a different reviewer.
- Search through PostgreSQL full-text and substring matching. An optional local ONNX encoder supports experimental semantic and hybrid search, related discussions and duplicate-post suggestions.

### Architecture and data design

React, TypeScript and Ant Design run behind a same-origin NGINX proxy. A Java 25 Spring Boot modular monolith handles sessions, authorization, discussions and moderation. JDBC and Flyway keep queries and schema changes explicit in PostgreSQL 16. The community is the tenant boundary. Composite foreign keys enforce resource ownership, and reads resolve accessible boards before ranking search results or counting replies. Revoking access also removes the discussion from the reader’s saved-post view.

Ownership changes commit atomically. Background jobs lease indexing work, run inference outside the transaction and recheck the post version before publishing vectors. The forum and keyword search remain usable with the encoder off. [Architecture and ER diagrams](#architecture-diagrams) · [Permission model](docs/mvp-design.md) · [Engineering walkthrough](docs/portfolio/interview.md)

### Quick start

With Python 3.10+ and Docker Compose v2, run the following from the repository root. The first build needs network access.

```sh
python ops/portfolio/release.py start
```

Open the [read-only demo](https://localhost:18541). It uses a self-signed local TLS certificate and contains three synthetic communities, eight discussions and eight replies. For registration, posting or moderation, run `python ops/portfolio/release.py start --live --port 18542` and register in the [separate writable installation](https://localhost:18542). [Operations and rollback](docs/portfolio/operations.md) · [API reference](docs/api/README.md)

### Verification, limitations and roadmap

The original RC passed 29 Java tests, 19 frontend tests, ten browser scenarios with the encoder off and two with real inference. The restore rehearsal compared all 18 tables against an isolated database. The owner manually accepted the RC homepage. Implementation was AI-assisted. [Verification record](docs/portfolio/verification.md) · [Current main CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain)

Long Chinese keyword queries can miss relevant posts, and cross-language ranking can favor results in the query language. Related-post suggestions sometimes return unrelated material. Next steps are independent multilingual relevance judgments, hands-on review of the remaining screens and off-host backups and continuous monitoring for the live demo. [Lightsail deployment evidence](docs/lightsail-acceptance.zh-CN.md) · [Retrieval measurements and failure cases](docs/semantic-search-report.zh-CN.md) · [Release report](docs/portfolio/release.zh-CN.md)
