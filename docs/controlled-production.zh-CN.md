# Phase 3 实机验收与 V15 Web 更新

本页保留升级前的验收回报及回退命令。后续 Web 实机更新、公网开放与备份验证见[正式发布记录](production-release.zh-CN.md)。

## 运营者在 Lightsail 上验证的事项

部署基线为受控论坛 V15 候选 `91fb9d1`。下表来自运营者的实际验收回报。

| 范围 | 实机结果 |
| --- | --- |
| 数据库 | PostgreSQL 16.16 正常运行，Flyway V14 → V15 成功，共 22 张表。运行账号 `forum_runtime` 正常工作。 |
| 社区与账号 | 三个原有社区完成所有权移交，两名正式管理员均能登录。普通用户已人工完成注册、登录、发帖和回复。 |
| 注册表单 | 原版本的 `website` 字段意外可见。留空时注册成功，填写时注册被拒绝。 |
| HTTPS | 模拟证书续期及 Nginx 重载成功。 |
| 功能测试后资源 | 整机可用 276 MiB。API 186.7 / 416 MiB，DB 41.2 / 160 MiB，Web 4.047 / 32 MiB。 |

上述内存数据是功能测试结束后的单次观测。持续公网负载、在独立设备上的异地冷恢复、下一次真实 CA 自动续期，以及此次前端更新在运营者设备和密码管理器上的表现，仍待实机验证。当前注册与写入状态以该主机的 `/api/site` 为准。[原版安全评估](controlled-hardening.zh-CN.md)

## 修复与隔离验收

- 注册表单的通用样式跳过隐藏输入框，保留 `website` 表单值、原注册票据和限流。字段不进入键盘导航，带有关闭自动填充和常见密码管理器的忽略标记。最终镜像的浏览器测试确认字段确实不可见，填值被服务端拒绝，清空并重新取得票据后可以注册。
- 评论区可见“回复”“取消回复”“举报评论”。读屏名称仍能区分目标编号，提交沿用原 ID 和权限检查。浏览器验证了三种语言的按钮文本和指定评论的举报流程。
- 首页根据配置显示注册状态，页脚提供 GitHub 源码链接。拥有社区数及全站社区数提示放在创建社区表单，正文长度说明放在发帖、编辑和回复表单。其他资源与频率提示也放在相应操作旁。
- 候选六项 CI 通过，包含 11 项浏览器用例。1 GiB、2 GiB 无 Swap 隔离虚拟机分别使用同一候选的实际镜像，均达到原有五项配额边界、恢复 22 张表且 OOM 为零。独立归档回滚通过，包括证书钩子、加密恢复和历史版本数据保留。两档虚拟机受控写入阶段最低可用内存分别为 398、1,389 MiB，这两项是 CI 数据。

## 制品身份与安全

源码 `dc734bc97240581dd475a45780b0da67cd19a5e2`。构建采用原 V15 制品的 API 和 DB 镜像，逐一比对镜像身份，仅替换 Web。候选 ZIP 保留至日本时间 **2026-12-14 04:54**。

| 核验对象 | SHA-256 |
| --- | --- |
| 下载 ZIP | `96d31f213ccd2da89fa411776fd31a7fa14d26529f7d2b291fc45a1db94d6f2b` |
| ZIP 内的 `forum-demo.tar` | `1af2591be5cb7e2c5d0c3e4f9d79cf1a6d1a51c61d619eb262b43cd3a3712c12` |
| 新 Web 镜像配置 | `7eae64c72460740f490b9cd92f43d6182047fae79f60ef14008558efcb2a37bc` |
| 原 API 镜像配置 | `022c29891d83c159ce7b4c407742a12b622e34833fde7038748cff8b28e85f10` |
| 原 DB 镜像配置 | `52fc216ec48532e70bda66ceb3d46a40b32cb97aebca5d0b48fe7141e540ea10` |

[下载候选 ZIP](https://github.com/KatheJin/community-platform/actions/runs/48630892019/artifacts/16449936546) · [候选 CI](https://github.com/KatheJin/community-platform/actions/runs/48630913884) · [打包与回滚](https://github.com/KatheJin/community-platform/actions/runs/48630892019) · [完整扫描及虚拟机证据](https://github.com/KatheJin/community-platform/actions/runs/48630892019/artifacts/16450706992)

Trivy 报告 DB 3 Critical、82 High、204 Medium、199 Low、30 Unknown。API 与 Web 各级告警均为零。与上一版按镜像、严重级别、公告、软件包、安装版本和修复版本逐条核对，518 条记录一致。[剩余风险清单](evidence/controlled/hardening-48573173483.csv)

## 运营者从现有 V15 仅更新 Web

在工作站的新目录内核验 ZIP 及内层 tar。每步校验成功后再继续。复制下列四个小包文件到主机的独立目录，保留旧版 V15 清单、既有受保护配置及可恢复备份。

```bash
set -euo pipefail
: "${ZIP:?candidate ZIP path}"
echo "96d31f213ccd2da89fa411776fd31a7fa14d26529f7d2b291fc45a1db94d6f2b  $ZIP" | sha256sum -c -
unzip -p "$ZIP" forum-demo.tar >forum-demo.tar
echo '1af2591be5cb7e2c5d0c3e4f9d79cf1a6d1a51c61d619eb262b43cd3a3712c12  forum-demo.tar' | sha256sum -c -
tar -xf forum-demo.tar forum-demo/web-image.tar.gz forum-demo/image_identity.py \
  forum-demo/image-manifest.json forum-demo/SHA256SUMS
(cd forum-demo && sha256sum -c --ignore-missing SHA256SUMS)
```

在主机维护窗口使用 Bash，将 `NEW` 设为核验后的小包目录，`OLD` 设为原 V15 清单目录。升级前记下 HTTPS 页面和 `/api/site` 的状态。`web-recreate` 读取现有 controlled 和 HTTP 配置，仅重建 Web，期间 HTTPS 可能短暂中断。

```bash
set -euo pipefail
: "${OLD:?verified V15 baseline directory}" "${NEW:?verified web update directory}"
cd /srv/community-platform
test -f .lowcost/controlled
dc=(docker compose -p communityplatform-lowcost --env-file .lowcost/stack.env \
    -f compose.lowcost.yaml -f compose.controlled.yaml)
if [[ -f .lowcost/nginx-http.conf ]]; then dc+=(-f ops/lowcost/compose.http.yaml); fi
server_ids() { "${dc[@]}" ps -q db api | sort; }
before=$(server_ids)
test "$(printf '%s\n' "$before" | wc -l)" -eq 2
web=communityplatform-web:portfolio-v0.1.0
live_web=$(docker inspect -f '{{.Image}}' "$("${dc[@]}" ps -q web)")
test "$(docker image inspect -f '{{.Id}}' "$live_web")" = "$(docker image inspect -f '{{.Id}}' "$web")"
rollback=$(mktemp -d)
docker save "$web" | gzip -1 >"$rollback/web.tar.gz"
gzip -dc "$rollback/web.tar.gz" | python3 "$NEW/image_identity.py" "$OLD/image-manifest.json" web
gzip -dc "$NEW/web-image.tar.gz" | python3 "$NEW/image_identity.py" "$NEW/image-manifest.json" web
docker load -i "$NEW/web-image.tar.gz"
docker save "$web" | python3 "$NEW/image_identity.py" "$NEW/image-manifest.json" web
bash ops/lowcost/demo web-recreate
test "$before" = "$(server_ids)"
```

复核 HTTPS、三语言页脚和 `/api/site`。按既有授权和开关检查注册页、社区创建表单以及评论操作。本次更新无需运行 Flyway、重新移交社区、调整线上开关或重启数据库与 API。如需回退，在同一 Bash 会话重新装入刚保存的旧 Web 并复核服务：

```bash
docker load -i "$rollback/web.tar.gz"
docker save "$web" | python3 "$NEW/image_identity.py" "$OLD/image-manifest.json" web
bash ops/lowcost/demo web-recreate
test "$before" = "$(server_ids)"
```
