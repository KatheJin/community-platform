# CommunityPlatform

[![Portfolio RC CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain) · [Live forum / 公開フォーラム](https://forum.rongqianjin.com) · [Repository](https://github.com/KatheJin/community-platform)

[日本語](#ja) · [English](#english) · [正式发布报告（中文）](docs/production-release.zh-CN.md)

<a name="ja"></a>

## 日本語

CommunityPlatform は、運営者の異なる複数のコミュニティを一つのアカウントで利用できる掲示板です。たとえば、あるコミュニティの管理者が、別のコミュニティでは一般メンバーとして参加できます。画面は日本語・英語・簡体字中国語に対応し、投稿は元の言語で表示します。

<img src="docs/evidence/rc-mobile.jpg" width="290" alt="日本語のモバイル版。スレッドの件名、タグ、返信数、更新時刻が並ぶ">

公開サイトでは新規登録、ログイン、投稿、返信、コミュニティ作成を利用できます。Lightsail 1 GiB で稼働し、アカウントと投稿は PostgreSQL に永続化します。[フォーラムを開く](https://forum.rongqianjin.com)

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

### 公開運用と容量検証

- 所有者、管理者、モデレーター、一般メンバーの権限をコミュニティごとに判定します。認証済みの利用者とアクセス元を考慮した頻度制限、CSRF 対策、登録チケットを併用し、登録と書き込みを個別に停止できます。常駐 API と Flyway は異なるデータベースロールを使います。
- アカウント1万、コミュニティ100、ボード1,000、投稿1万、返信5万を上限とします。PostgreSQL が業務行と利用数を同じトランザクションで更新します。1 GiB と 2 GiB の隔離 VM で上限まで投入し、最後の返信枠を競う2トランザクションのうち1件だけが成功しました。
- 本番では Web だけを更新し、API と DB は稼働を継続しました。毎日04:00（日本時間）の age 暗号化バックアップを設定し、初回の手動実行と別の端末での復号を確認しました。定時起動と本番データを使った完全復元は引き続き確認が必要です。[公開時の記録・残存リスク](docs/production-release.zh-CN.md) · [復元手順](docs/controlled-operations.md)

### 初期 RC の検証と検索の制約

開発時の RC では Java のテスト 29 件、フロントエンドのテスト 19 件、ブラウザー試験はモデル無効時 10 件・有効時 2 件が通過しました。バックアップから別のデータベースに復元し、18 テーブルの内容も照合しました。RC のホーム画面は所有者が手元で確認しています。開発には AI を利用しました。[検証記録](docs/portfolio/verification.md) · [このリポジトリの CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain)

言語をまたぐ検索と関連記事の推薦は実験段階です。長い中国語の検索文で該当する投稿を取りこぼしたり、無関係な記事を推薦したりする場合があります。今後の課題は、複数言語の話者による関連度評価、検索結果の継続的な検証です。[公開デモの実機検証](docs/lightsail-acceptance.zh-CN.md) · [検索実験と失敗例](docs/semantic-search-report.zh-CN.md) · [画面の比較](docs/portfolio/visual-review.md)

## English

CommunityPlatform is a multi-tenant discussion forum for independently governed communities. A user can moderate one board, participate in another community as a member and browse public discussions as a guest. English, Japanese and Simplified Chinese interfaces share the same API and preserve the original language of posts.

![Desktop discussion feed with community navigation, tags, reply counts and activity times](docs/evidence/rc-desktop.jpg)

Registration and posting are open on the [live forum](https://forum.rongqianjin.com). Registered users can create communities, manage membership and participate in public discussions. The production deployment runs on a 1 GiB Lightsail instance with persistent accounts and content.

### Core features

- Discover communities, browse recent activity, filter by tag and save discussions. Compose in Markdown with a preview and a tab-local draft, then follow replies through notifications.
- Manage invitations, join requests, ownership transfers, custom roles and board-level grants. Moderators can review reports, record decisions and route appeals to a different reviewer.
- Search through PostgreSQL full-text and substring matching. An optional local ONNX encoder supports experimental semantic and hybrid search, related discussions and duplicate-post suggestions.

### Architecture and data design

React, TypeScript and Ant Design run behind a same-origin NGINX proxy. A Java 25 Spring Boot modular monolith handles sessions, authorization, discussions and moderation. JDBC and Flyway keep queries and schema changes explicit in PostgreSQL 16. The community is the tenant boundary. Composite foreign keys enforce resource ownership, and reads resolve accessible boards before ranking search results or counting replies. Revoking access also removes the discussion from the reader’s saved-post view.

Ownership changes commit atomically. Background jobs lease indexing work, run inference outside the transaction and recheck the post version before publishing vectors. The forum and keyword search remain usable with the encoder off. [Architecture and ER diagrams](#architecture-diagrams) · [Permission model](docs/mvp-design.md) · [Engineering walkthrough](docs/portfolio/interview.md)

### Production security, capacity and recovery

| Boundary | Implementation and verification |
| --- | --- |
| Tenant and role | Membership, ownership, custom roles and board grants are scoped to a community. Reads, search and aggregates share the board-access policy. Composite foreign keys prevent cross-community references. |
| Public writes | Spring Security sessions, secure cookies, CSRF, registration tickets and a honeypot protect the browser flows. Account, source and global admission limits bound writes. Registration and writes have separate emergency switches. The running API uses a restricted database login. Migrations use the schema owner. |
| Transactional limits | PostgreSQL updates counters in the transaction that creates or transfers a resource. Both no-swap VM budgets reached 10,000 accounts, 100 communities, 1,000 boards, 10,000 posts and 50,000 replies. Two simultaneous attempts at the last reply slot yielded one commit. |
| Measured concurrency | At full capacity, two writers and two readers completed 56 writes and 52 reads in 20 seconds on each VM. p95 was 113.24 ms at 1 GiB and 111.12 ms at 2 GiB. These are bounded experiments. Sustained public load remains under observation. |
| Deployment and recovery | A verified Web image was deployed without recreating API or DB. Isolated rehearsals restored 22 V15 tables and tested rollback. The operator verified an encrypted production backup on a separate device. A complete off-host restore of that production backup remains pending. |

The production DB scan retains 3 Critical and 82 High package findings. The release record identifies each remaining risk, its exposure and the operator's follow-up. [Release evidence](docs/production-release.zh-CN.md) · [Per-finding inventory](docs/evidence/controlled/hardening-48573173483.csv) · [Backup and recovery runbook](docs/controlled-operations.md)

### Quick start

With Python 3.10+ and Docker Compose v2, run the following from the repository root. The first build needs network access.

```sh
python ops/portfolio/release.py start
```

Open the [read-only demo](https://localhost:18541). It uses a self-signed local TLS certificate and contains three synthetic communities, eight discussions and eight replies. For registration, posting or moderation, run `python ops/portfolio/release.py start --live --port 18542` and register in the [separate writable installation](https://localhost:18542). [Operations and rollback](docs/portfolio/operations.md) · [API reference](docs/api/README.md)

### Historical RC verification and search limitations

The original RC passed 29 Java tests, 19 frontend tests, ten browser scenarios with the encoder off and two with real inference. The restore rehearsal compared all 18 tables against an isolated database. The owner manually accepted the RC homepage. Implementation was AI-assisted. [Verification record](docs/portfolio/verification.md) · [Current main CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain)

Long Chinese keyword queries can miss relevant posts, and cross-language ranking can favor results in the query language. Related-post suggestions sometimes return unrelated material. Independent multilingual relevance evaluation remains open. The production release record tracks ongoing monitoring and recovery drills. [Lightsail deployment evidence](docs/lightsail-acceptance.zh-CN.md) · [Retrieval measurements and failure cases](docs/semantic-search-report.zh-CN.md) · [Release report](docs/portfolio/release.zh-CN.md)
