# 执行清单：旧账户 Token 退役 inventory 隔离修复

> 状态：R35 BLOCKED / RELEASE HOLD
> 候选 ID：`s22-cloudflare-token-retirement-execution-recovery-20260823-05`
> 规格：`cloudflare-token-retirement-spec-20260823-01` / `APPROVED`
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：用户已批准计划并授权连续 `@build auto` 与 Cloudflare/D1/Pages 发布操作；删除仍需动作时确认

## 冻结历史

- R26：缺精确 attempt-root exclusion，baseline 前 blocked；request/receipt 只读。
- R30：两个历史嵌套 checkout 目录项进入 inventory，baseline 前 blocked；request/receipt 只读。
- R30 blocked todo：`work-products/evidence/section22/blocked-token-retirement-r30-todo.md`。
- 两次均未访问 Cloudflare、零外部写入；更早计划、evidence、baseline 和测试 work 保持原位。

## 批准基线

- 候选计划：`work-products/plan.md`
- 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-recovery-20260823-05/plan.md`
- 批准状态：`APPROVED`
- 批准 receipt：2026-08-23，用户明确批准计划、连续执行 `@spec|@plan|@build auto|@review|@debug|@ship`，并授权 Cloudflare/D1/Pages 发布操作；计划与 create-new 快照原始字节一致。
- 批准边界：只执行 SPEC 第 23 节和当前计划；删除按钮前动作时确认仍为独立硬门。

## 状态账本

| 任务 | 状态 | 波次 | attempt | 依赖 | 并行 |
|---|---|---:|---|---|---|
| S22-R34 | completed | 0 | `run-20260823-s22-r34-01` | 计划批准 + `@build auto` | 否 |
| S22-R35 | blocked | 1 | `run-20260823-s22-r35-01` | R34 + 动作时确认 | 否 |
| S22-R36 | pending | 2 | `run-20260823-s22-r36-01` | R35 | 否 |
| S22-R37 | pending | 3 | `run-20260823-s22-r37-01` | R34—R36 | 否 |

## 任务清单

- [x] S22-R34 身份与保护清单冻结
  - 状态：completed
  - owner：`main-agent:s22_r34`
  - 输出：inventory/fingerprint/baseline/terminal 全绿；目标、保护集合、最小 Token、Worker Secret 键名与生产用量只读预检通过；零外部写入。

- [ ] S22-R35 动作时确认并删除账户级 `uxuvideo`
  - 状态：blocked
  - owner：`main-agent:s22_r35`
  - 输出：收到动作时确认后的重验发现 Pages `release/current` 保护输入漂移；删除提交 0、外部写入 0；attempt 永久 consumed。

- [ ] S22-R36 删除后生产认证与匿名烟测
  - 状态：pending
  - owner：`main-agent:s22_r36`
  - 输出：生产烟测 evidence、receipt、baseline。

- [ ] S22-R37 脱敏证据与执行账本收口
  - 状态：pending
  - owner：`main-agent:s22_r37`
  - 输出：最终报告、receipt、todo 终态、baseline。

复选框只由显式状态派生：仅 completed 使用 `[x]`。todo 只由主代理写，不进入 baseline 资源集。

## 当前边界

- 当前计划已获批准，可创建唯一 R34 request。
- 每个 request 在 create 前必须通过 inventory 规范扫描和 target fingerprint。
- R35 已 blocked；R36—R37 不解锁，必须使用全新恢复任务与 attempt。
- 新删除 attempt 的最终按钮前仍须重新冻结页面事实并满足动作时确认。
- 不修改产品、Pages、D1、Worker 配置/部署、其他 Token、commit 或 push。
