# 执行清单：旧账户 Token 退役执行合同修复

> 状态：BLOCKED / RELEASE HOLD
> 候选 ID：`s22-cloudflare-token-retirement-execution-recovery-20260823-04`
> 规格：`cloudflare-token-retirement-spec-20260823-01` / `APPROVED`
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：用户已批准当前计划并授权连续 `@build auto` 与 Cloudflare/D1/Pages 发布操作；删除仍需动作时确认

## 冻结历史

- `s22-cloudflare-token-retirement-execution-20260823-03` 已批准但 R26 在 baseline 创建前 blocked；计划快照保持只读。
- R26 blocked todo：`work-products/evidence/section22/blocked-token-retirement-r26-todo.md`。
- R26 request、debug 和 receipt 保持只读；`run-20260823-s22-r26-01` 永久 consumed，未访问 Cloudflare且外部写入为 0。
- 更早候选、Section 22 release evidence、execution baseline 与测试 work 目录均保持原位。

## 批准基线

- 候选计划：`work-products/plan.md`
- 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-recovery-20260823-04/plan.md`
- 批准状态：`APPROVED`
- 批准 receipt：2026-08-23，用户明确批准计划、连续执行 `@spec|@plan|@build auto|@review|@debug|@ship`，并授权 Cloudflare/D1/Pages 发布操作；当前计划与 create-new 快照逐原始字节一致。
- 批准边界：只执行 SPEC 第 23 节和当前计划；删除按钮前动作时确认仍是独立硬门。

## 状态账本

| 任务 | 状态 | 波次 | attempt | 依赖 | 并行 |
|---|---|---:|---|---|---|
| S22-R30 | blocked | 0 | `run-20260823-s22-r30-01` | 计划批准 + `@build auto` | 否 |
| S22-R31 | pending | 1 | `run-20260823-s22-r31-01` | R30 + 动作时确认 | 否 |
| S22-R32 | pending | 2 | `run-20260823-s22-r32-01` | R31 | 否 |
| S22-R33 | pending | 3 | `run-20260823-s22-r33-01` | R30—R32 | 否 |

## 任务清单

- [ ] S22-R30 身份与保护清单冻结
  - 状态：blocked
  - owner：`main-agent:s22_r30`
  - 输出：仓库 inventory 在 baseline 创建前拒绝两个嵌套 checkout 目录项；未启动、零 Cloudflare 访问、零外部写入；attempt 永久 consumed。

- [ ] S22-R31 动作时确认并删除账户级 `uxuvideo`
  - 状态：pending
  - owner：`main-agent:s22_r31`
  - 输出：最多一次精确删除、evidence、receipt、唯一 request/baseline。

- [ ] S22-R32 删除后生产认证与匿名烟测
  - 状态：pending
  - owner：`main-agent:s22_r32`
  - 输出：生产烟测 evidence、receipt、唯一 request/baseline。

- [ ] S22-R33 脱敏证据与执行账本收口
  - 状态：pending
  - owner：`main-agent:s22_r33`
  - 输出：最终报告、receipt、todo 终态、唯一 request/baseline。

复选框只由显式状态派生：仅 completed 使用 `[x]`。todo 只由主代理写，且不得进入 execution-baseline 资源集。

## 当前边界

- R30 因两个保留的嵌套 checkout 目录项未被精确排除而 blocked；request/attempt 不得修改或重用。
- R31—R33 保持 pending 且未解锁；新计划必须新增 inventory 规范化预检并使用新任务/attempt。
- R31 最终删除按钮前必须取得动作时确认。
- 不修改产品、Pages、D1、Worker 配置/部署、其他 Token、commit 或 push。
