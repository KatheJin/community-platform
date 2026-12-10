# Phase 3 · 受限开放论坛验收

从 `63b52b3` 开始的实现位于 [Draft PR #2](https://github.com/KatheJin/community-platform/pull/2)。公开站点继续保持原配置。应用模式、配额和数据保留规则见 [ADR 0012](adr/0012-controlled-public-forum.md)，镜像风险与运营边界见[安全复核](controlled-security.zh-CN.md)，切换和回滚见[操作手册](controlled-operations.md)。

首次整机实验 [48544321171](https://github.com/KatheJin/community-platform/actions/runs/48544321171) 在两档无 swap 虚拟机中达到 10,000 个账号、100 个社区、1,000 个版块、10,000 篇帖子及 50,000 条回复。其请求时延包含测试客户端节流等待；最终候选单独测量实际 HTTP 请求耗时。

[后续六项常规 CI](https://github.com/KatheJin/community-platform/actions/runs/48547071062) 已通过。最终候选另行核验两档整机预算、扫描身份及上一版真实二进制回滚。公网写入放行仍待运营者审批。
