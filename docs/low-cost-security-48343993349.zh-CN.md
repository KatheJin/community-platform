# 低成本公网 Demo 镜像安全审查

2026-12-10 JST。审查对象为提交 `17540e124036dffab74b1d50402a6cadb75b82c0` 的 Linux amd64 分发包，PostgreSQL 16.16、pgvector 0.8.7、Debian 12。**放行此制品用于公开浏览、仅含合成数据的只读作品 Demo。** 放行以使用下列摘要、原有 Compose 和入口限制为条件。允许发布的范围不包括存储私人数据、开放注册、提供通用 SQL 或允许用户上传文件。实际服务器入口、证书和备份由部署者按手册验收。[部署手册](ubuntu-demo.md)

## 制品与验收

分发作业对实际构建的三个镜像运行 Trivy 0.77.0，检查所有严重度。它从 Docker 导出归档重算各镜像配置的 SHA-256，与镜像检查结果和三个 Trivy JSON 的 Metadata.ImageID 比对，再把同一份 images.tar.gz 放进两个独立虚拟机。两档均从本地归档导入，以禁止构建和拉取的模式运行。独立复核作业校验小型证据 ZIP 的 SHA-256、所有成员的 CRC，并把三个原始 JSON 的镜像 ID 与分发清单、整机实验的 images.txt 再次逐一比对。镜像 ID 为 Docker 配置摘要。[分发及整机实验](https://github.com/KatheJin/community-platform/actions/runs/48343993349) · [归档复核作业](https://github.com/KatheJin/community-platform/actions/runs/48365487358/job/148523201174)

| 对象 | SHA-256 |
| --- | --- |
| 分发下载 ZIP | `266b28b7f398b20f98ecf4b93877403de54eb9db555695976646c11f4acc344f` |
| 部署者导入前校验的 forum-demo.tar | `c3f20e307c62d8743966e1da951508439d277cb4d151e87e5345299b030b1c34` |
| 两档虚拟机共用的 images.tar.gz | `1173df3eb229f9c6f23e46b040bbc85be5c10e1e1da73b8c9001d92f67e3ec9a` |
| 原始扫描与实验数据 ZIP | `fd61efafcc90c2b52f32d0a99feda9f376b575335fa6707888babeddc994927a` |
| PostgreSQL + pgvector 镜像 | `c1cb15317ce06b76966a5ea53778034e42c88ddbca9497b2b8c0b7609fb071da` |
| Spring Boot 镜像 | `5f445f193195ec74af00a25944385dfff853a317f6e835aaf170aa0d845f880b` |
| NGINX + React 镜像 | `e8ced132deec2217f52494fcd203c9008ac2b5b786a02e77623ec0e69c0dbf44` |

| 无 swap、1 vCPU | Linux 可见 / 最低可用内存 | 4 客户端、90 秒的请求数 / 错误 | p95 | OOM kill | 恢复及重启 |
| --- | --- | --- | --- | --- | --- |
| 1 GiB | 960 / 420 MiB | 540 / 0 | 36.76 ms | 0 | 18 张表，Docker 重启通过 |
| 2 GiB | 1966 / 1410 MiB | 542 / 0 | 29.47 ms | 0 | 18 张表，Docker 重启通过 |

分发作业同时验证 PostgreSQL 16 旧数据目录升级和已有向量索引。相同发布代码对应的六项 PR 回归全部通过。另一次独立从头构建的预算任务在 Maven 镜像构建阶段退出，尚未启动虚拟机。上表直接取自分发作业内对最终制品的成功实验。1 GiB 为短时测试的最低候选规格，线上目标实际可见 909 MiB。实验没有测量攻击流量、长时间内存变化或该服务器的真实负载。[六项回归](https://github.com/KatheJin/community-platform/actions/runs/48344011327) · [另一次构建失败记录](https://github.com/KatheJin/community-platform/actions/runs/48343992709)

## 漏洞与可达性

数据库镜像扫描计数为 Critical 4、High 107、Medium 235、Low 202、Unknown 32。API 和 Web 在这次扫描的全部严重度均为 0。以下逐项审查覆盖全部 111 条 Critical/High、60 个不同 CVE。Debian 包的 85 条记录在 Trivy 的 FixedVersion 为空；26 条 Go 标准库记录均列有修复工具链。附表保留每个包、安装版本、扫描器修复字段、风险触发条件、发行版归属及公告。其他发行版的修复用于跟踪，勿将其他 Debian suite 的二进制包混装到 Bookworm。[逐包审查 CSV](evidence/distribution-48343993349.csv) · [原始归档](https://github.com/KatheJin/community-platform/actions/runs/48343993349/artifacts/16305093390)

| Critical | 受影响的实际操作及 Demo 暴露 | 修复与处置 |
| --- | --- | --- |
| CVE-2026-6653 / libxml2 | 当前 Debian 回移植包含 XML 内部子集解析的释放后使用，恶意 XML 可导致进程崩溃。Linux 也受影响。公开浏览和关键词搜索走固定 SQL 和绑定参数，代码检查未发现把访客输入交给 SQL/XML 的路径。泄露数据库凭据、增加 XML 查询或导入不可信备份会改变判断。 | Bookworm 的 2.9.14+dfsg-1.3~deb12u6 仍受影响，Debian 标记延后。上游修复在 2.11.0，注意 Debian 有版本回退记录。优先跟进 Bookworm 回移植。 [Debian](https://security-tracker.debian.org/tracker/CVE-2026-6653) |
| CVE-2025-7458 / SQLite | 需要攻击者的 SQL 在 SQLite 引擎中执行，可崩溃或读取进程内存。镜像内有 libsqlite3-0，没有 sqlite3 命令包。论坛的 JDBC 和全文搜索均使用 PostgreSQL，未发现 SQLite 调用或文件导入接口。 | 已装 3.40.1-2+deb12u2，Bookworm 未列修复，上游 3.42.0 已修。 [SQLite](https://www.sqlite.org/cves.html) · [Debian](https://security-tracker.debian.org/tracker/CVE-2025-7458) |
| CVE-2023-45853 / zlib1g | 问题在 MiniZip 写 ZIP 的函数。Bookworm 的 zlib1g 不编入该实现。精确镜像的软件包清单中也没有独立的 minizip 或 libminizip1。此项对所报二进制不适用，保留扫描记录。 | Debian 的独立 minizip 源包在 Bookworm 的修复版本为 1.1-8+deb12u1。 [Debian](https://security-tracker.debian.org/tracker/CVE-2023-45853) |
| CVE-2025-68121 / Go crypto/tls | 扫描目标为 /usr/local/bin/gosu，构建工具链 v1.24.6。漏洞需要使用 Go TLS 恢复会话且两次握手间信任根配置改变。gosu 在容器启动时切换身份并执行数据库进程。公网 TLS 由 NGINX 终止，未发现访客握手进入此函数的路径。 | 此 CVE 修于 Go 1.24.13、1.25.7 等。其余 Go 项目也需覆盖。优先使用上游已替换该静态程序的镜像，或用受支持的已修复工具链重建 gosu，再重新扫描和验收。单独安装新版 Go 不会改变其二进制。 [Go](https://pkg.go.dev/vuln/GO-2026-4337) · [gosu](https://github.com/tianon/gosu) |

### 107 条 High 的解释

| 分类 | 包记录数 | 影响、前提和修复优先级 |
| --- | ---: | --- |
| MIT Kerberos | 56 | 14 个公告映射到四个库包。可能影响 KDC、kadmind 或票据认证。库仍在，原始清单无 krb5-kdc 和 krb5-admin-server，部署采用口令 JDBC。新开 Kerberos 服务或启用 GSS 认证需重审。Debian 为这批问题列有 trixie 的 1.21.3-5+deb13u2。 |
| gosu 中的 Go 标准库 | 25 | 涉及证书、HTTP/2、URL、DNS、MIME、模板、XML 和文件路径处理，均须实际执行对应功能。未识别启动助手处理访客数据的路径。CVE-2026-39836 的 Windows 条件与分发平台不符。26 项 Go 发现合计所列的修复门槛可由 Go 1.26.10 或 1.27.3 对应分支覆盖。未作函数级动态覆盖证明。 |
| libxml2 | 6 | 原生解析、XPath/XPointer 相关边界、输出和资源处理可能影响内存安全、数据或可用性。尤其应保护应用数据库凭据。涉及 Python 绑定的一项在 OS 清单中无 python3-libxml2。各分支修复见附表。 |
| SQLite | 5 | 需要 SQLite FTS5、损坏的 SQLite 索引或 session changeset 等输入。未发现公开入口消费这些数据。SQLite 将 CVE-2026-11822 与 CVE-2026-11824 列为同一问题，仍保留两条。 |
| 系统和维护工具 | 15 | ncurses 4 条、Perl 4 条、systemd 4 条，另有 gzip、libacl 和 OpenLDAP 各 1 条。所需路径包括 infocmp、Perl Archive::Tar、不可信压缩档、特权 ACL 操作、LDAP、systemd-homed。后者软件包未安装。维护和恢复只能接受受保护来源。 |

## 放行条件与复审触发点

- 公网业务仅开放 HTTPS，由 NGINX 执行既有请求速率、连接和请求体限制。PostgreSQL 与 Spring Boot 没有宿主机发布端口。管理员单独限制 SSH。上线时从外部核实可达端口和证书，并确认有效 CSRF 下的业务写入仍返回 403。
- 保留只读开关、原有权限检查、关键词回退和镜像内容。仅使用合成演示数据。forum_app 是非超级用户但拥有数据库；一旦凭据泄露或出现任意 SQL 路径，存储和 XML 风险均需重新评估。保护数据卷、脚本、凭据和备份，只恢复可信备份。
- 保留原始扫描等级。若开放注册、SQL、XML、上传、Kerberos 或私有数据，或更换镜像、发布端口，需重新评审。出现已用功能可远程触达的漏洞时应暂停暴露。跟踪 Debian 安全更新及上游 gosu 修补，替换镜像后重新扫描、恢复和复验内存预算。
- 本结论基于已归档的扫描、上游公告、部署配置、源代码与集成实验。未做攻击载荷验证、主机渗透测试或 AWS 实机验收。仅此摘要对应的三镜像制品获得上述范围内放行。早期分发包 48340582945 继续暂停使用。
