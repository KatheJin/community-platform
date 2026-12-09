# 低成本只读演示部署验证记录

实验基于公开版本 v0.1.0（`f055ba2501bff1112e2408ff340b22a31c98ac8e`）。应用程序取自该提交。轻量 Compose、运维脚本和整机预算测试位于独立的 `experiment/low-cost-demo` 分支。

| 验证项 | 已有证据 |
| --- | --- |
| 正式版基线 | [公开发布 CI](https://github.com/KatheJin/community-platform/actions/runs/48293779501) 的 backend、frontend、operations、retrieval、connectivity、portfolio 六个作业全部成功。此运行使用正式版配置。 |
| 轻量配置 | 本地解析 Compose，并检查服务、内存上限、端口、运行模式和镜像配置。前端原有 19 项测试通过。 |
| 1 vCPU / 1 GiB、无交换空间 | 待独立虚拟机实测；尚无启动时间、峰值内存、延迟或稳定性结论。 |
| 1 vCPU / 2 GiB、无交换空间 | 同上。608 MiB 是三个容器的配置上限之和，不能用来推断操作系统和 Docker 的实测开销。 |
| 公网运维 | 已提供域名、证书轮换、自动重启、定时备份及隔离恢复配置。尚未在公网申请证书或执行部署。 |

## 复现实验

在公开仓库推送实验分支后，从 [Actions](https://github.com/KatheJin/community-platform/actions) 选择 **Low-cost demo budget rehearsal**，核对运行的提交。下载 `budget-results`。每档成功时输出 `1024.json` 或 `2048.json`，同时核对浏览器检查、备份恢复和重启结果。失败时查看对应作业日志及失败报告。保留原始报告后再决定规格。

对比时记录镜像构建和导出耗时、镜像导入耗时、冷启动耗时、可用内存最低值、三个容器各自峰值、1 和 4 客户端的成功请求数及 p50/p95、OOM 和意外重启。小数据集和短时间测试只能支持相同规模的作品展示；持续运行、系统升级和真实网络流量仍需额外余量。首次实验前不建议据此购买服务器。

[配置、运行与恢复手册](low-cost-demo.md)
