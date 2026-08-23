# 执行清单：旧账户 Token 退役保护发布身份恢复

> 状态：R41 COMPLETED / SHIP GO / PRODUCTION VERIFIED
> 候选 ID：`s22-cloudflare-token-retirement-protected-release-recovery-20260823-06`
> 规格：`cloudflare-token-retirement-spec-20260823-01` / `APPROVED`
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：用户已批准计划、连续 `@build auto` 与 Cloudflare/D1/Pages 发布操作；最终删除按钮仍受动作时确认硬门约束

## 冻结历史

- R26：缺精确 attempt-root exclusion，baseline 前 blocked；零 Cloudflare 访问、零外部写入。
- R30：两个历史嵌套 checkout 目录项进入 inventory，baseline 前 blocked；零 Cloudflare 访问、零外部写入。
- R34：身份与保护清单冻结 completed；零外部写入。
- R35：收到动作时确认后的 baseline 重验发现 Pages `release/current` 保护输入漂移；删除提交 0、外部写入 0；attempt 永久 consumed。
- R35 blocked todo：`work-products/evidence/section22/blocked-token-retirement-r35-todo.md`；evidence/receipt/request/manifest 均保持只读。

## 批准基线

- 候选计划：`work-products/plan.md`
- 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-protected-release-recovery-20260823-06/plan.md`
- 批准状态：`APPROVED`
- 批准 receipt：2026-08-23，用户确认精确 action_id，并要求后续连续完成直到发布任务；此前已批准计划与 `@spec|@plan|@build auto|@review|@debug|@ship`，并授权 Cloudflare/D1/Pages 发布操作。
- 批准边界：只执行 SPEC 第 23 节和当前恢复计划；R39 最终删除按钮前仍须动作时确认。

## 状态账本

| 任务 | 状态 | 波次 | attempt | 依赖 | 并行 |
|---|---|---:|---|---|---|
| S22-R38 | completed | 0 | `run-20260823-s22-r38-01` | 计划批准 + `@build auto` | 否 |
| S22-R39 | completed | 1 | `run-20260823-s22-r39-01` | R38 + 动作时确认 | 否 |
| S22-R40 | completed | 2 | `run-20260823-s22-r40-01` | R39 | 否 |
| S22-R41 | completed | 3 | `run-20260823-s22-r41-01` | R38—R40 | 否 |

## 任务清单

- [x] S22-R38 当前 release 与页面身份重冻结
  - 状态：completed
  - owner：`main-agent:s22_r38`
  - 输出：当前 release、唯一目标、保护 Token、Worker 配置键、D1、logs 状态与生产用量重冻结；terminal GREEN，外部写入 0。

- [x] S22-R39 动作时确认并一次删除账户级 `uxuvideo`
  - 状态：completed
  - owner：`main-agent:s22_r39`
  - 输出：唯一删除提交已完成；目标缺失、保护集合保持、匹配审计事件可见；外部写入 1，attempt 已消费且禁止重试。

- [x] S22-R40 删除后生产认证与匿名烟测
  - 状态：completed
  - owner：`main-agent:s22_r40`
  - 输出：生产 HTTP/安全、版本、认证四项用量、匿名拒绝、结构化 404、deployment、D1 binding、键名及 logs/traces 全绿；外部写入 0。

- [x] S22-R41 脱敏证据、账本与 ship 收口
  - 状态：completed
  - owner：`main-agent:s22_r41`
  - 输出：证据/receipt/todo 对账、计划快照、保护身份、候选卫生与 terminal 全绿；`@review` 无 Critical/Important；`@ship` GO，生产已验证且无需重复部署。

复选框只由显式状态派生：仅 completed 使用 `[x]`。todo 只由主代理写，不进入 baseline 资源集。

## 当前边界

- R38—R41 均已完成；四个 request/attempt 保持唯一且不可重放。
- R38 baseline 创建后禁止重建 Pages `release/current`。
- 每个 request 在 create 前必须通过 inventory 规范扫描和 target fingerprint。
- R39 已在 R38 页面重冻结与动作时确认后完成唯一一次删除，attempt 已消费且禁止重试。
- 不修改产品、Pages tracked tree、D1、Worker 配置/部署、其他 Token、commit 或 push。
