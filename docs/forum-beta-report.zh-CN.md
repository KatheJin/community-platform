# CommunityPlatform 产品 Beta 开发报告

2026 年 12 月 9 日。实验分支 `experiment/forum-beta` 从 Functional MVP 的 `0e741fe` 创建。交付入口为[独立 Draft PR #3](https://github.com/KatheJin/CommunityPlatform/pull/3)，目标分支为 `experiment/forum-mvp`。

## 已实现与验收

| 范围 | 实际交付 | 验收方式 |
| --- | --- | --- |
| 三语言 | 英语默认，中文和日语可随时切换。导航、表单、角色、权限、审核、通知、错误、日期、确认框与 Ant Design 使用同一偏好。用户输入的名称和正文原样显示。 | 238 个消息键的占位符检查。浏览器刷新、跨页面导航、日语角色配置和 API 枚举回读。 |
| 产品界面 | 首页社区卡片和已加入社区、可筛选的发现页、社区侧栏、版块与帖子、评论、资料、管理分区和通知收件箱。提供跳至正文、键盘焦点、移动布局和操作失败反馈。 | 三种视口的实际页面截图，自动检查横向溢出，验证键盘取消删除对话框。 |
| 身份与审核 | 登录和注册有独立的来源限额。仅健康探针公开。稳定错误代码由前端翻译。处理举报前核对完整内容摘要，避免按旧证据隐藏已编辑帖子。 | CSRF、登录会话轮换与注销、隐私与授权、并发限额、过期举报证据和权限撤销回归。 |
| 成员与所有权 | 邀请、接受、七天到期与撤销，私有社区申请、审批与拒绝。当前所有者可将社区转给现有活跃成员，随后可退出。 | 并发转让只有一个成功；回滚保留原所有者且不产生审计记录。重复、过期及错误接收者的请求被拒绝。 |
| 通知与资料 | 帖子及评论回复、邀请、申请结果、角色变化、举报与申诉结果均有站内通知。支持已读状态、默认头像、可选公开简介、自己的社区与最近帖子。 | 私有访问权撤销后重新请求通知及个人内容；拒绝通知省略社区名称和 ID；验证另一账号不能修改接收者的已读状态。 |
| 部署与数据 | 开发与 HTTPS 容器环境使用独立卷。前后端镜像、反向代理、Secure Cookie、健康检查、受限数据库账号、备份和恢复脚本均已交付。 | 从源码构建镜像，以受信任的测试证书通过 HTTPS 调用真实 API。在新库中恢复并比较全部 14 张表。 |

## 测试与实测

代码提交 `80a6b92` 已通过 Java 25 Maven Wrapper 的 14 个 Surefire 用例、8 个 Failsafe/PostgreSQL 用例，以及 Node 24 下的 17 个前端用例、类型检查和生产构建。Windows 沙盒内 `npm.cmd test` 的 17 项全部通过，Compose 配置检查通过。本地离线 Maven 缓存缺少 Failsafe 3.6.1，npm 离线缓存缺少 Vite，Docker 管道访问被拒绝。完整构建和数据库验收使用 [GitHub Actions](https://github.com/KatheJin/CommunityPlatform/actions/runs/48108237175)。

同一提交的 **8 个 Playwright 用例全部通过**。浏览器经过 Vite 同源代理访问真实 Spring Boot 和 PostgreSQL。合计 **47 项测试通过**（14 + 8 + 17 + 8）。此外，独立的 operations 作业验证两个镜像、TLS、Secure Cookie、数据库恢复及性能场景。这些运维检查单独计数。

运行过的主要命令为 `./mvnw --batch-mode --no-transfer-progress verify`、`npm ci`、`npm run typecheck`、`npm test`、`npm run build`、`npm run test:e2e` 和 `BETA_ACCEPTANCE=1 python3 ops/verify_stack.py`。早期 CI 曾因制图工具缺失、日语选择框可访问名称不精确而失败。制图已改用现有 Chromium，表单已补齐明确标签。原有业务断言继续执行。

| PostgreSQL 16 场景 | 命中行数 | 执行时间 |
| --- | ---: | ---: |
| 英语 observatory | 40 | 4.569 ms |
| 中文「社区活动指南」 | 40 | 4.858 ms |
| 中文子串「活动」 | 0 | 4.477 ms |
| 日语「地域交流会」 | 40 | 4.625 ms |
| 日语子串「交流」 | 0 | 4.463 ms |

批量写入并执行 ANALYZE 后，上述计划均未使用 `post_search`。同一英语检索在 VACUUM ANALYZE 后使用 GIN，执行时间为 **0.517 ms**。同社区写入三轮的平均事务延迟分别为 5.855、6.02、5.942 ms，四社区为 4.067、4.173、4.048 ms。其他运行曾出现相反的快慢次序，因此保留原有加锁语义。

本轮归档 58,467 字节。校验涵盖真实 API 创建的账户、帖子、邀请与通知。备份恢复、逐表指纹一致性检查和恢复库写入均成功。

这些查询来自同一恢复测试库的 20,000 篇合成帖子。全文查询附带版块访问过滤；时间是 PostgreSQL 执行计划的执行时间。四客户端写入试验每轮 200 个事务，每种社区分布重复三轮。GitHub 托管机器的缓存、并行作业调度和安装版本会影响结果。检索词只覆盖本次合成语料。

## 浏览器证据

以下为 CI 运行 48108237175 从真实浏览器输出生成的缩略图。环境为 Ubuntu 26.04、Node 24.22.3、Playwright 1.65.2、Chromium Headless Shell 159.0.8154.6。视口为英语 1280×850、简体中文 768×850、日语 390×850。截图使用隔离测试账户及通过 API 写入的内容。

![社区发现、版块、帖子、个人资料、通知、审核与管理页实拍](evidence/beta-browser.jpg)

人工检查缩略图可见移动端导航换行、搜索与发帖控件保留、桌面侧栏和多语言文字布局。发现版块列表不足一页时仍会渲染空分页条，交付时已移除空导航。CI 自动检查可视宽度，并通过键盘取消删除。可下载 [11 张原尺寸 PNG](https://github.com/KatheJin/CommunityPlatform/actions/runs/48108237175/artifacts/16187204926) 和 [PostgreSQL 执行计划](https://github.com/KatheJin/CommunityPlatform/actions/runs/48108237175/artifacts/16188929313)。Actions 制品保留 14 天，仓库内缩略图和本报告可长期查阅。

## 接口与数据变更

| 入口或模块 | 责任与权限变化 |
| --- | --- |
| `/api/communities/{id}/invitations`、`/intents` | 本社区管理者创建和撤销邀请、处理申请。只有邀请接收者可以接受。原有管理员按已有账号直接接纳成员的接口继续可用。 |
| `/api/membership/requests`、`/api/membership/invitations` | 登录用户按分享的社区 ID 申请，或查看自己的有效邀请。申请提交不会返回私有社区详情。 |
| `/api/communities/{id}/owner` | 仅当前所有者可转移给活跃成员。清除转移双方的自定义授权和版主职责，新所有者从社区行取得权力。 |
| `/api/notifications`、`/{id}/read` | 相同的数据库可见性查询约束列表与已读操作。只有接收者可读。 |
| `/api/profiles/me`、`/{handle}`、`/me/posts` | 本人修改简介；其他登录用户仅可看主动公开的简介。个人帖子列表按当前成员身份和版块权限过滤。 |
| Flyway V8 | 成员申请与邀请、唯一待处理约束、资格变化时的邀请失效。 |
| Flyway V9 | 个人简介、通知、事务内事件生成、动态通知可见性。 |
| Flyway V10 | 举报证据摘要与状态约束、角色授权变更与所有权转移通知。 |

## 待人工审查与范围边界

- 评估是否保留管理员直接接纳成员的 MVP 行为，确定所有权纠纷和账号恢复流程。
- 确定私有社区邀请披露、举报证据、已读通知、软删除及备份的保留期限。历史举报缺少完整摘要时仍可驳回，新隐藏操作需重新举报。
- 默认头像在本地生成。点赞、收藏、关注及文件头像上传留待另行设计。公开简介的受众为已登录用户，成员列表和个人活动不对外公开。
- 会话与限额保存在单进程内，代理后的用户共享来源预算。公网部署、多实例会话、独立迁移账号、密钥轮换和正式灾备目标均待审查。
- 中日文检索按 PostgreSQL 的 simple 配置处理整词。词内子串和日语词形分析仍有局限。保留社区级写锁，待真实工作负载证明需要后再拆分。
- 浏览器覆盖 Linux Chromium。Windows 宿主机浏览器、Safari、Firefox、屏幕阅读器和高并发生产流量均未验收。

## 启动与追溯

Windows 开发栈可使用 `http://127.0.0.1:15175`，完整容器栈使用 `https://localhost:18443`。演示命令创建随机账户、社区和帖子，项目中没有固定演示口令。具体命令见[本地运行、演示及恢复手册](beta-runbook.md)。

设计记录见 [ADR 0007](adr/0007-beta-localization-and-security.md)、[ADR 0008](adr/0008-membership-and-privacy.md)、[ADR 0009](adr/0009-query-and-runtime-boundaries.md) 和[独立安全审查](beta-review.md)。完整提交记录可在 [PR 提交页](https://github.com/KatheJin/CommunityPlatform/pull/3/commits) 查看。
