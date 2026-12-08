# CommunityPlatform · Phase 0 / 1 开发报告

交付分支为 `chore/project-foundation`，基线为 `e940e2f`。Windows 独立检出位于 `C:\GitHub\CommunityPlatform\foundation-checkout`。原仓库的 Git 元数据在开发会话中只读，因此在子目录建立独立检出。审阅入口为 [Draft PR #1](https://github.com/KatheJin/CommunityPlatform/pull/1)。

## 交付清单

| Task | 实际交付与验收 |
| --- | --- |
| 001 | 根目录 README、AGENTS、PLANS 和忽略规则记录项目入口、约束、分阶段验收标准。 |
| 002 | 产品文档区分已确定范围、待审 MVP 方案及待决问题，覆盖公开/私有社区、成员、角色、版块、讨论、举报与申诉。 |
| 003 | 七个模块的职责、依赖方向和概念模型已经整理。五份 ADR 记录模块化单体、租户隔离、资源授权、身份认证和数据库完整性。 |
| 004 | 保留 Java 25 和 Spring Boot 4.2.0，增加环境配置、参数校验、Problem Details、日志约定、健康探针和测试 JVM 启动代理，修复 Linux Wrapper 可执行位。 |
| 005 | 专属 Compose 项目、数据库、回环端口、卷和 Flyway V1 已验证。V1 仅记录迁移起点。 |
| 006 | React、TypeScript、Vite、Ant Design、概览页、状态页、未知路由处理与依赖锁文件均已提交。 |
| 007 | 状态页通过同源 Vite 代理查询真实后端，支持重试。浏览器测试覆盖正常、故障提示及恢复。 |
| 008 | JUnit、Testcontainers、Node 测试和 Playwright 均已执行；见下表。 |
| 009 | GitHub Actions 在 Linux 分别执行后端、前端和跨服务测试。Actions 使用固定提交，工作流令牌仅申请读取仓库内容的权限。 |
| 010 | 审查了错误响应、跨域配置、凭据、数据库边界、事务设计和构建可复现性。修复项和剩余限制见下文。 |

## 测试结果

以下完整回归来自 [Actions 运行 48083606077](https://github.com/KatheJin/CommunityPlatform/actions/runs/48083606077)。同一轮的三个作业均成功。PR 的 Checks 页面保留后续工作流修订及报告提交的独立运行记录。

| 环境 | 命令或检查 | 实测结果 |
| --- | --- | --- |
| Linux / Temurin 25 | `./mvnw --batch-mode --no-transfer-progress verify` | BUILD SUCCESS。Surefire 11 项，Failsafe 1 项，无失败、错误或跳过。 |
| Linux / Testcontainers | `MigrationIT`，由上述 verify 执行 | PostgreSQL 16.16 空库应用 V1，校验成功；再次迁移执行 0 项，public 中仅有迁移历史表。 |
| Linux / Node 24 | `npm ci`、`npm run typecheck`、`npm test`、`npm run build` | 安装、类型检查和生产构建均成功，客户端 13 项通过。该次 npm 安装报告 0 个已知漏洞。 |
| Linux / Compose + Chromium | `docker compose up -d --wait`、启动带 postgres profile 的 JAR、查询迁移历史、`npm run test:e2e` | 数据库健康，V1 成功记录恰好 1 条。真实 API 返回 UP。浏览器用例 1 项通过，依次验证在线、模拟代理 502、恢复真实响应。 |
| Windows 开发会话 | `npm.cmd test`、`docker compose config --quiet` | 客户端 13 项通过；提供临时环境变量时配置有效，缺少密码时 Compose 拒绝解析。项目名、回环绑定与卷名均已核验。 |
| Windows 开发会话 / JDK 25.0.5.1 | 使用已有依赖直接编译主源码，通过 JUnit Platform 运行上下文及降级测试 | 独立运行 3 项，全部通过。该结果仅涉及可离线执行的子集。 |
| Windows 开发会话 / 完整验证 | `.\mvnw.cmd verify`、npm registry ping、Docker API、直接启动 Tomcat | Maven Central 和 npm 的 DNS 访问受限，Failsafe 依赖未缓存；Docker 管道拒绝访问，Tomcat 本地回环连接也受限。完整验收使用上述 Linux CI。宿主机已由项目所有者另行验证工具可用。 |

## 审查结果与设计边界

* 在测试 JVM 启动时加载 Boot 管理版本的 Mockito，解决 Java 25 动态附加告警。保留初始上下文测试；故障路径通过真实的 DOWN 健康指标验证。
* HTTP 实测区分两份契约。公开 API 仅返回 status；Actuator 根健康端点同时列出公开探针组名。精确断言覆盖这两种响应，另有 400、405、404、CORS 和 503 检查。
* PostgreSQL 默认绑定 127.0.0.1:55432，使用 communityplatform-dev_pgdata。密码从环境读取。迁移检查使用 Testcontainers 独立数据库。审阅覆盖专属资源命名、敏感文件忽略规则和锁文件中 145 项包记录的来源及完整性。开发期间未操作 Status Monitor 的数据库、容器或卷。
* 首期只有一个后端部署单元。浏览器通过同源路径调用 API。数据库基础设施独立于租户策略，应用默认可在无库模式启动。涉及库可用性的验收显式启用 postgres profile。
* CI 回归与静态审查覆盖本阶段的代码和配置。前端生产构建仍有来自依赖的非阻断性指令提示。业务权限、租户数据泄漏测试和生产部署需要在对应功能形成后验证。

## 目录与本地运行

| 位置 | 内容 |
| --- | --- |
| backend/src/main/java/io/github/kathejin/community/foundation | 健康 HTTP API 与全局异常处理 |
| backend/src/main/resources | 应用环境配置、db/migration/V1__foundation_checkpoint.sql |
| backend/src/test/java | 上下文、健康契约、降级及迁移测试 |
| frontend/src、frontend/tests、frontend/e2e | 页面和客户端、Node 测试、Chromium 测试 |
| compose.yaml、.github/workflows/ci.yml | 专属开发数据库与持续集成 |
| docs/product.md、docs/architecture.md、docs/adr | 产品范围、模块接口、设计备选及取舍 |

在 Windows 的独立检出中打开两个 PowerShell。第一个在 backend 设置 `$env:JAVA_HOME='C:\JDK'`，运行 `.\mvnw.cmd spring-boot:run`。第二个在 frontend 运行 `npm.cmd ci` 和 `npm.cmd run dev`。打开 [本机状态页](http://127.0.0.1:15173/status)。数据库模式的首次建库、安全生成和复用密码、端口覆盖及停止命令见[本地运行手册](development.md)。

## 提交与下一步

| 工作内容 | 已发布提交（按组） |
| --- | --- |
| 工程文档、产品需求、模块设计 | `333ed4b`、`1980226`、`785c082` |
| HTTP 基础、数据库和 Mockito 修复 | `f885ede`、`4e276a3`、`e9837a9` |
| 前端与开发代理 | `c3d3eea`、`9cbfb2c` |
| 测试、CI、依赖锁 | `39127cd`、`27d7aad`、`649bdcd` |
| 健康契约、Compose 端到端验收、真实故障指标 | `deac92f`、`a351e8f`、`14a84d9` |
| 固定 Actions 版本及 npm 缓存 | `97f8bfe` |

包含本报告提交的完整列表可从 [PR 提交记录](https://github.com/KatheJin/CommunityPlatform/pull/1/commits) 或 `git log --reverse --oneline e940e2f..HEAD` 查看。

下一阶段建议先由项目所有者确认认证来源、社区可见性、租户隔离方式、所有者数量及权限优先级。然后实现“创建社区并原子建立首位所有者”，以事务回滚、并发创建和跨社区访问拒绝为首批业务验收案例。
