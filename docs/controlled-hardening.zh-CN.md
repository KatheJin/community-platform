# Phase 3 发布前安全加固

后续运营者实机验收、界面修复与 V15 Web 单服务更新见[实机验收记录](controlled-production.zh-CN.md)。以下保留原候选的隔离验收和剩余风险。


以 `79fa6c7` 为基准，沿用 Draft PR #2、现有数据和配额。此前的业务验收保留在[原报告](controlled-report.zh-CN.md)。本次上线决定需同时核对制品身份、写入状态下的攻击面、恢复能力和目标主机资源。

**建议进入运营者控制的封闭实机验收，暂缓公网注册与写入。** 候选 `91fb9d1` 的六项 PR CI、打包扫描及独立回滚演练全部通过。默认 `FORUM_READ_ONLY=true`、`FORUM_REGISTRATION=false`、`FORUM_WRITES=false`。真实主机、真实管理员和第二台备份设备仍需运营者亲自验收。

## 候选制品与复核

| 项目 | 核验值 |
| --- | --- |
| 应用、运行包、镜像构建源码 | `91fb9d121b25d9255fef68b957c047e1bc8e791d` |
| 内层 `forum-demo.tar` SHA-256 | `fee50808944ffeb23757414b4c00e2795b531c7ad689d9f948d3d74e15d23d9c` |
| 下载 ZIP SHA-256 | `1af607f8079782c16351c947c94229817814523a508c476d3d2ab4016845cbd8` |
| 证据 ZIP SHA-256 | `012714669bcc1beca3a310ee8d10ba1149b7e76a02ad3a4be67533434fa862ec` |
| 数据库 / API / Web 镜像 | 三组完整 SHA-256 见[机器可读候选记录](evidence/controlled/hardening-48573173483.json) |

[下载 linux/amd64 候选 ZIP](https://github.com/KatheJin/community-platform/actions/runs/48573173483/artifacts/16418953068) · [扫描、逐条处置及虚拟机证据](https://github.com/KatheJin/community-platform/actions/runs/48573173483/artifacts/16419278733) · [六项 PR CI](https://github.com/KatheJin/community-platform/actions/runs/48573193458) · [打包和回滚](https://github.com/KatheJin/community-platform/actions/runs/48573173483)。制品保留至 日本时间 2026-12-14 00:06，证据包至 日本时间 2026-12-25 00:06。先核对外层 ZIP，再核对 tar。解包后验证 SHA256SUMS 和 image-manifest.json。[原版回滚 ZIP](https://github.com/KatheJin/community-platform/actions/runs/48519916500/artifacts/16391932790) 到期更早，为日本时间 2026-12-13 19:06，SHA-256 为 `3922908c35bb9388d681a1bb15c4f57fb0d0d9043eae8bff77774ed26800b4cc`。两版制品均需在各自到期前独立保存。

| 镜像 | Critical | High | Medium | Low | Unknown |
| --- | ---: | ---: | ---: | ---: | ---: |
| db | 3 | 82 | 204 | 199 | 30 |
| api | 0 | 0 | 0 | 0 | 0 |
| web | 0 | 0 | 0 | 0 | 0 |

数据库的 4 Critical / 107 High 降至 3 / 82，消除 1 Critical 和 25 High。API 和 Web 均为 0。余下 85 个严重度为 High 或 Critical 的软件包记录涉及 34 个不同公告，本次 Trivy 未列出这些已安装 Bookworm 包的修复版本。保留 Medium、Low、Unknown 及重复涉及不同包的公告。扫描覆盖已归档镜像中的操作系统、JAR 和 gosu 二进制，未使用忽略规则。另修复了评级 Unknown 的 CVE-2026-39824，将 gosu 的 golang.org/x/sys 从 v0.1.0 升至 v0.44.0，并核对 Go 模块摘要。完整扫描的所有剩余条目均无所列修复版本。实际组件为 PostgreSQL 16.16、pgvector 0.8.7、glibc 2.36-9+deb12u15、gosu 1.20 / Go 1.27.5。

[永久剩余漏洞清单](evidence/controlled/hardening-48573173483.csv) 的每一行对应一个扫描命中。High/Critical 带有具体调用条件。原始报告和包含 reachability、mitigation、residual 的全量 `scans/all-findings.csv` 在证据包中。永久清单的 `OS` 表示数据库镜像中需要本地进程、依赖库或维护工具调用的待核查项。`DB` 表示数据库服务或扩展本身。两类均持续跟踪，不作不可达认定。限制数据端口、应用 SQL 权限与维护输入。遇到可用兼容修复、增加数据库调用或改变网络边界时重跑评估。[26 条已消除告警及各自修复版本](evidence/controlled/hardening-48573173483.json)

## 精确镜像的隔离验收

| 虚拟机预算 | 内核可见 | 受限写入最低可用 | 整轮最低可用 | 满容量 20 秒写 / 读 | 满容量 p95 | OOM |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1024 MiB | 961 MiB | 393 MiB | 393 MiB | 56 / 52 | 126.8 ms | 0 |
| 2048 MiB | 1967 MiB | 1384 MiB | 1384 MiB | 56 / 52 | 121.83 ms | 0 |

两台虚拟机均为 1 vCPU、无 Swap，包含 10,000 账号、100 社区、1,000 版块、10,000 帖和 50,000 回复。使用两名已登录写者与两名匿名读者，两个 20 秒窗口均无请求错误。最后一个回复名额只有一笔提交成功，22 张表恢复后逐表比对一致。这些数字界定本次负载，不能外推长期吞吐。实机可见内存为 909 MiB，低于 1 GiB 虚拟机的内核可见值。

同一归档还通过旧 PG16 卷启动、向量数据及索引查询、V15 拒绝无效所有权与成功迁移、实际数据账号权限检查、两名管理员的 HTTPS 登录和三个社区的所有权核验，以及中日英浏览器流程。恢复演练检查密文损坏、错误私钥、保护配置与 TLS 私钥恢复、紧急关停后默认关闭。证书部署钩子拒绝错配密钥，原 Web 容器完成新旧证书切换。旧运行包用独立恢复的 18 张 V14 表显示原 8 个讨论，V15 后新增数据单独保留。公网 CA 续期和实际主机切换仍由运营者在获准窗口完成。

早期构建曾因 Maven Central 限流失败。候选构建保留 Wrapper，严格校验制品，在 429 时可经 Google 托管的 Central 镜像重试。该源码后端 Maven Verify 的 20 项单元测试和 16 项集成测试均无失败或跳过，前端 20 项测试通过。本机通过 6 项 Python 测试。Windows 沙箱阻止 Git Bash 创建运行对象，Linux 脚本的实际执行结果以上述 Actions 为准。[镜像说明](https://docs.cloud.google.com/docs/buildpacks/java#google_cloud_hosted_maven_central_mirror)

## 数据库与执行权限

- 保留 PostgreSQL 16、Debian 12 Bookworm 和适配 PG16 的 pgvector 软件包。镜像构建从同一发行版的仓库升级已安装包。该路径保留 PG16 数据目录和原 glibc 系列。更换 PostgreSQL 主版本需要单独升级数据目录，更换 libc 或排序规则还需检查现有文本索引。未将其他发行版的单个修复包安装进 Bookworm。[PostgreSQL 支持周期](https://www.postgresql.org/support/versioning/) · [Debian LTS](https://wiki.debian.org/LTS)
- 从 gosu 1.20 的上游提交 `29b939aa5bd4dc588af765b8248f6e39150d2565` 重新编译，固定 Go 1.27.5、禁用 cgo，校验模块内容，保留 Go 和依赖许可。构建验证降权到 postgres，并要求 Trivy 在交付镜像的实际 gosu 路径识别该标准库。原镜像里的 26 条可修复记录集中在这个静态链接的二进制。[gosu 源码](https://github.com/tianon/gosu/tree/29b939aa5bd4dc588af765b8248f6e39150d2565) · [Go 发布记录](https://go.dev/doc/devel/release)
- 停止 API 后，用原库所有者 `forum_app` 一次性执行 Flyway。长期运行的 API 以 `forum_runtime` 登录，关闭 Flyway。运行账号没有角色管理、建库、创建对象或临时表权限。它只能执行应用需要的业务读写，无法直接改配额计数、Flyway 历史、受信任管理员、封禁标记和平台审计。写入配额、通知和搜索队列的触发器使用固定搜索路径。数据库不发布主机端口。[权限清单](../ops/controlled/runtime-grants.sql) · [会话与负向权限检查](../ops/controlled/ci/runtime-contract.sql)
- 全站共用一个业务数据库账号。它必须能校验密码、更新凭证并写入相应租户的数据。跨租户授权仍依赖 Spring 和 tenant-qualified SQL。如果 API 或业务数据库凭证失陷，攻击者可读取或改动一部分真实业务数据。数据库角色拆分缩小这一范围，无法代替应用授权。宿主机、Docker socket、受保护配置和备份身份持有人属于高信任边界。

## 如何阅读逐项风险清单

CSV 按镜像、软件包版本与公告编号逐项列出。每一项的 `control` 对应下表。对未做函数级验证的项目保留不确定性。即使当前业务没有对应入口，后续新增导入格式、数据库能力、运维工具或认证方式也会改变判断。

| control | 核查路径 | 日常缓解与剩余风险 |
| --- | --- | --- |
| PARSER | SQLite、XML 或 XSLT 解析 | 禁止上传数据库、XML 导入和任意 SQL，仅还原核验过来源的备份。SQL 账号失陷或新的解析接口会增加暴露。 |
| PKG | APT、dpkg、签名验证、密钥管理 | 仅在受控构建中使用受信任的软件源和密钥。映像构建与宿主维护输入仍需保护。 |
| AUTH | Kerberos、LDAP、SASL、PAM、登录工具 | 论坛使用 PostgreSQL 口令认证，未配置目录登录或 KDC。更改认证方式、启用系统登录或导致本地代码执行时需复核。 |
| HOST | 设备、挂载、系统服务和访问控制 | 数据库容器使用内部网络和专属卷，不授予来访者宿主管理能力。检查宿主、初始化进程和受信任挂载。 |
| CRYPTO | 加密库、证书或 ASN.1 处理 | 公网 HTTPS 在 Web 终止。DB 内部连接、系统库和运维程序各自核对实际调用。限制证书输入和客户端来源。 |
| ARCHIVE | 压缩、解压或归档处理 | 论坛禁止附件。对升级、备份和恢复输入核验来源与完整性。直接导入不可信归档将改变暴露。 |
| NATIVE | libc、编译器运行库或 PostgreSQL 调用的本地库 | 进程可实际装载这些库。参数化查询、限制查询预算和隔离数据库降低暴露。不能据此排除业务可触发的原生缺陷。 |
| TOOL | 终端、脚本、通用 Linux 工具及其库 | 核对各公告涉及的实际可执行文件和输入。只允许运营者运行维护脚本，不将用户文本作为命令、路径或终端定义。依赖库也可能被服务进程装载。 |

## 仍需处置的 Critical

| 漏洞 | 当前调用路径、缓解措施与剩余风险 |
| --- | --- |
| CVE-2025-7458 · SQLite | 业务使用 PostgreSQL JDBC。未发现论坛接收 SQLite 文件或执行用户提供的 SQLite SQL 的入口。宿主维护工具若处理外来 SQL，须重新评估。Debian 将 Bookworm 标为受影响，Trixie 已修复。[Debian](https://security-tracker.debian.org/tracker/CVE-2025-7458) |
| CVE-2026-6653 · libxml2 | 公开输入为受限文本，应用写入使用参数化 SQL。数据库内的 SQL/XML 和有权执行 SQL 的用户仍能扩大暴露范围。只接受经真实性核验的恢复输入，持续追踪供应商修复。Debian 将 Bookworm 和 Trixie 均标为受影响。[Debian](https://security-tracker.debian.org/tracker/CVE-2026-6653) |
| CVE-2023-45853 · zlib | 受影响路径在 MiniZip 写入器。Debian 说明 Bookworm 的 zlib 二进制包未包含相应源码，当前论坛也不提供 ZIP 上传或打包接口。保留 Trivy 的原始记录。若新增归档工具或向用户提供打包功能，应重新核对具体二进制。[Debian](https://security-tracker.debian.org/tracker/CVE-2023-45853) |

## 运营与放行

1. 两名经过独立核实的管理者各自在私密终端输入不同的密码，离线创建正式账号。首次创建拒绝重复 handle。接管脚本将 Systems Workshop、Interface Studio 交给第一人，Field Notes 交给第二人。核对三个 ID、登录后的实际所有者和已有的管理授权。
2. 用已有第二台设备保存 age 私钥，在论坛主机只安装公钥。异地保存加密数据库、配置和 TLS 材料，并在独立渠道记录清单摘要。每次轮换验证新副本后再处理上一份。CI 的工作站目录是隔离演练，真实跨设备传输、私钥保管和从第二台设备冷恢复仍需运营者验证。
3. 先留存上版二进制及 V14 备份，再验收默认关闭的 V15。在维护窗口核对 909 MiB、无 Swap 主机的可用内存、OOM、磁盘/WAL、连接数、延迟和错误率。确认备份可以还原、关闭开关可以持久生效后，记录剩余风险和决定。真实账号写入与公开注册分别决策。回到 V14 时从独立旧快照恢复，保留上线后的数据库及快照供核对和补录。
4. 账号封禁使现有会话失效。帖子或回复可按租户和目标隐藏，操作记录进入平台审计。密码遗失和数据删除请求需独立验证身份，再处理所有权、证据、备份及保留规则。操作指令、无证明时的处理方式以及恢复后重放删除决定均见[运营与恢复手册](controlled-operations.md)。
