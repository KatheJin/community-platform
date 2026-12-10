# 公网只读演示验收

[论坛](https://forum.rongqianjin.com) 于 2026-12-10 JST 上线。以下为部署者提供的 AWS 实机验收记录。分发基线为 [48343993349](https://github.com/KatheJin/community-platform/actions/runs/48343993349)，其三份扫描对应的配置摘要见[基线审查](low-cost-security-48343993349.zh-CN.md)。

| 项目 | 实机结果 |
| --- | --- |
| 规格 | AWS Lightsail 东京，2 vCPU、1 GB RAM、40 GB SSD，当时套餐 7 USD/月。Linux 可见 909 MiB，未启用 swap。 |
| 运行环境 | Ubuntu 24.04、Docker Engine 29.1.3、Compose 2.40.3、containerd snapshotter。 |
| 入口与 TLS | Cloudflare 仅提供 DNS。Let's Encrypt HTTPS 可用，Certbot 模拟续期成功，部署钩子和 NGINX 证书重载已验证。 |
| 访问边界 | PostgreSQL 和 Spring Boot 均未发布宿主机端口。公网 /api/site 返回 {"demo":true}。带有效 CSRF 的注册请求返回 403，监控接口返回 404。 |
| 恢复 | 独立恢复后，18 张表的行数及内容摘要逐表相符。 |
| 镜像身份 | 导入后 inspect 的 ID 和 Size 与构建清单不同。重新导出三个实际标签，按 manifest.json 指向的配置原始字节计算 SHA-256，三项均与安全扫描匹配。 |

运行约 14 小时时，Web、API、DB 容器分别占用 3.91、198.2、49.92 MiB。整机可用内存为 265 MiB，磁盘使用率 17%，剩余 32 GB。1、5、15 分钟负载均值为 0.08、0.04、0.00。三个容器的 RestartCount 均为 0，OOMKilled 均为 false。

以上为一次短期实机观测，不能推算长期可用率、峰值容量或内存增长趋势。异地备份与持续运行监测仍待完成。后续制品的整机内存验收和扫描分别以其分发运行记录为准。
