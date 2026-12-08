# CommunityPlatform 功能 MVP 开发报告

实验基线为 `aa60834`。实验分支为 `experiment/forum-mvp`，审阅目标为 `chore/project-foundation`。[Draft PR #2](https://github.com/KatheJin/CommunityPlatform/pull/2) 包含代码、文档及完整提交记录。

## 实际实现

| 阶段 | 可直接操作的功能 | 主要验收 |
| --- | --- | --- |
| 身份 | 注册、登录、退出、个人页及已加入社区。服务端 Session、HttpOnly/SameSite Cookie、CSRF 与分版本加盐 PBKDF2。 | 重复注册、错误密码、缺少 CSRF、未登录操作、登录时轮换 Session ID、退出后旧会话失效。同密码的两个真实数据库账号得到不同哈希。 |
| 社区 | 创建与发现、公开和私有社区、加入和退出、按账号添加成员、移除与封禁。每个社区固定一位所有者。 | 创建事务一起写入社区、首位成员及审计；主动回滚不留残行。数据库拒绝删除或封禁所有者成员行。两个并发加入请求仅生成一条成员记录。 |
| 权限 | 五种基础身份、自定义角色的创建、修改、分配、撤销、退役，以及指定版块的版主职责。 | 私有社区和私有版块直接访问、搜索和案件列表均受授权约束；撤销后现有会话立即失去权限。普通成员不能提升自己，管理员不能授予管理员身份或跨租户管理。 |
| 讨论 | 版块页、发帖、详情、修改、软删除、评论和回复、置顶、锁定、分页、排序和筛选。 | 真实浏览器完成双用户协作路径；旧版本修改、锁定后回复、跨帖指定父评论均被拒绝。 |
| 搜索与治理 | PostgreSQL 全文搜索、帖子及评论举报、处理队列、隐藏、申诉、复审和审计。 | 权限过滤先于分页。隐藏帖子退出搜索；恢复评论后重新可见。原处理人不能决定申诉；支持驳回举报、维持或撤销原决定。 |
| 前端 | 首页、发现、注册/登录、个人页、社区/版块/帖子、成员及角色管理、举报及申诉页。 | 页面使用同源真实 API；表单处理等待和失败；列表有空状态。独立演示命令生成两个真实账号和一段对话。 |
| 工程 | PostgreSQL 16、Flyway V1–V7、JUnit、Testcontainers、Node 测试、Playwright、GitHub Actions。 | 核心路径在一次性数据库与实际 Spring Boot JAR 上运行。 |

## 测试与环境

以下结果来自包含完整业务用例的[回归运行 48094353535](https://github.com/KatheJin/CommunityPlatform/actions/runs/48094353535)，对应提交 `4d211f3`。报告提交本身的独立验证可在 [PR Checks](https://github.com/KatheJin/CommunityPlatform/pull/2/checks) 查看。

| 目录 / 环境 | 命令 | 实测结果 |
| --- | --- | --- |
| backend，Linux / Java 25 | `./mvnw --batch-mode --no-transfer-progress verify` | Surefire 11 项、Failsafe 6 项通过。后者包括历史及完整迁移、密码存储、事务回滚、关系约束和并发加入测试。 |
| frontend，Linux / Node 24 | `npm ci`、`npm run typecheck`、`npm test`、`npm run build` | 锁文件安装、类型检查、15 项客户端测试及生产构建通过。 |
| 真实服务，Linux | 启动 Compose 与 postgres profile 的应用，查询 Flyway 历史；`npm run demo -- --verify` | 演示脚本生成两个随机账号并通过 API 回读包含一条评论的帖子。CI 模式不打印密码。 |
| frontend，Chromium / API | `npm run test:e2e` | 6 项通过。覆盖双用户完整路径、会话和租户授权、内容与并发冲突、治理复审、私有版块角色与案件可见性、健康页断线恢复。 |
| Windows 会话 | `npm.cmd test`、`node --check frontend/scripts/demo.mjs`、`docker compose config --quiet`、`git diff --check` | 客户端 15 项通过；脚本语法、Compose 项目名、回环地址、55433 端口、专属卷及 Git 差异检查通过。 |

Windows 宿主机的 Docker 管道与依赖下载在当前沙盒受限，完整联调使用 Linux CI。本次没有在 Windows 宿主机启动持续运行的完整论坛实例。没有部署公网、创建 AWS 资源或操作其他项目。

## 代码与数据

七个模块分别位于 backend/src/main/java/io/github/kathejin/community 下的 identity、community、membership、authorization、forum、moderation、audit。已有 foundation 提供健康检查与错误响应。前端接口传输、公共表单、讨论、社区管理、案件分别位于 frontend/src。数据库模式和 SQL 权限函数位于 backend/src/main/resources/db/migration。

[模块接口、数据库 ER 图及迁移记录](mvp-design.md) · [权限矩阵](mvp-design.md#effective-permissions) · [临时决策 ADR](adr/0006-functional-mvp.md)

## 审查与修复

1. 逐项复查公开与管理路由、CSRF、Session 生命周期、凭据存储和错误响应。匿名读取限制在明确列出的公开路由。创建社区或版块必须显式提供可见性。演示账号使用随机密码。
2. 从成员、管理员和受委派版主的角度检查详情、列表、搜索、管理与案件读取路径。版块功能复用同一个数据库权限投影；复合外键阻止跨社区、跨帖关联。对权限撤销、角色退休及无关租户使用直接 API 断言。
3. 复查并发修改与数据库提交边界。所有者成员行受延迟复合外键保护；管理事件必须参加所在事务；保存同一基础角色不会意外清除委派。并发举报处理只有一个决定可以成功。
4. 复查模块间调用，提取 MembershipWriter、ThreadLookup 和 AuditLog，治理模块通过 CaseContent 操作内容。另行检查了仓库敏感文件特征、浏览器 HTML 渲染和令牌存储、Actions 固定版本与工作流权限。审查范围是本实验代码及本次依赖安装结果。
5. 首轮 CI 检出账户 Bean 同名冲突；首次治理浏览器测试暴露决策控件的定位超时。修复命名与控件标签后，治理路径通过。扩充个人页验收时，测试定位器同时匹配账号名与含账号名的社区名，随后改为精确匹配账号链接并重跑全套用例。历史 V1 仍有单独的精确迁移断言。

## 本地使用与演示

Windows 检出目录为 `C:\GitHub\CommunityPlatform\foundation-checkout`。运行手册提供可直接复制的 PowerShell 命令以及 POSIX 对应方式。默认数据库项目为 `communityplatform-mvp`，端口为 55433，API 为 18081，Web 为 15173。应用需使用 `postgres` profile。演示环境建议采用独立 Compose 项目、卷及端口，并从 frontend 运行 `npm.cmd run demo`。每次产生一组新的演示凭据。

[启动、停止、独立演示环境与复现测试](mvp-development.md)

## 未实现与人工审查项

* 所有权转移、账户找回、邮箱验证、OIDC/MFA、附件、通知、自动审核和生产部署留待后续。封禁只作用于该社区内的登录身份，公开内容对匿名访客仍可读。
* 自定义角色每个绑定一个范围和一个能力，可叠加多个角色。当前板级规则只有授权，没有显式拒绝规则。是否赋予管理员所有私有版块的管理权，需结合社区治理预期审阅。
* 私有社区由管理者直接添加已有账号；邀请接受、申请审批以及所有者失联的恢复流程尚待决定。独立复审需要第二名合资格管理者。
* 搜索作用于帖子标题和正文；评论未纳入索引，日语分词尚未专门优化。讨论有分页，成员、评论和案件列表适合小规模社区。审计页面展示最近 100 条事件。
* 共享表和显式社区键为当前隔离方案。生产数据库职责分离、RLS、HTTPS/Secure Cookie、注册与登录限流、证据保留期限、数据备份及恢复仍需评估。没有进行容量压测、第三方渗透测试或生产交付认证。

## 提交

| Git 提交 | 内容 |
| --- | --- |
| `3591adb` | docs: accept provisional MVP rules and establish experiment checkpoints |
| `3a30936` | feat: register local accounts and authenticate CSRF-protected sessions |
| `1de4bbe` | feat: enforce atomic ownership and tenant-scoped membership and board grants |
| `2477901` | feat: publish scoped discussions with replies, search and versioned moderation |
| `40348dc` | test: preserve V1 migration contract and verify functional schema |
| `f540ed4` | feat: build account and discovery flows with session-aware forms |
| `0066d74` | feat: connect board, discussion and membership management screens |
| `dcefbdc` | test: verify real two-user workflow and scoped authorization boundaries |
| `19dc678` | feat: surface scoped case reviews and community audit activity |
| `51f3df3` | test: check ownership rollback, concurrent joins and tenant integrity |
| `eb6b8fe` | feat: edit and retire delegated roles within the owning community |
| `4219f52` | feat: delegate moderator duties to individual boards |
| `45fac10` | feat: show joined communities and local roles on account profiles |
| `7dd54bc` | feat: generate isolated local demonstration accounts and conversations |
| `7a0545d` | test: verify board duties, thread conflicts, replies and search pagination |
| `a0056bb` | feat: implement scoped reports, content hiding and independent appeals |
| `aa2a6e2` | test: verify moderation and independent appeal through real browser sessions |
| `d61bc22` | refactor: separate membership, delegation, audit and forum lookup boundaries |
| `8bfe76a` | fix: preserve active owners and verify session and delegation invariants |
| `240a835` | chore: isolate experiment database and document repeatable local startup |
| `8cb3b96` | fix: version password hashes and test salted credential storage |
| `02a346d` | test: identify governance interaction failures and label decision controls |
| `95d14c2` | docs: publish functional module contracts, access matrix and database diagrams |
| `ec39d01` | test: verify private board roles and case isolation across tenants |
| `bbb6df7` | security: restrict anonymous reads to explicit public resource routes |
| `e73f5bf` | fix: require explicit visibility choices and bound moderation transitions |
| `cdc3571` | test: cover role retirement, membership lifecycle and alternate review outcomes |
| `efbd87f` | docs: distinguish implemented MVP behavior from foundation proposals |
| `5ddb350` | ci: keep browser failure logs scoped to Playwright diagnostics |
| `4d211f3` | test: select the account profile by its exact accessible name |

包含本报告及后续验收记录的完整 SHA、差异和顺序可在 [PR 提交列表](https://github.com/KatheJin/CommunityPlatform/pull/2/commits) 查看。
