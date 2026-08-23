# 执行清单：旧账户 Token 退役执行与生产复验

> 状态：BLOCKED / RELEASE HOLD
> 候选 ID：`s22-cloudflare-token-retirement-execution-20260823-03`
> 规格：`cloudflare-token-retirement-spec-20260823-01` / `APPROVED`
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：用户已批准当前计划并授权连续 `@build auto` 与 Cloudflare/D1/Pages 发布操作；删除仍需动作时确认

## 冻结历史

- 无效候选 `s22-cloudflare-token-retirement-20260823-01` 的计划快照保持只读。
- 候选 `s22-cloudflare-token-retirement-execution-20260823-02` 的 no-replace 快照因尾部空行未通过 diff hygiene，保持只读且未获批准。
- 其 blocked todo 已冻结于 `work-products/evidence/section22/blocked-token-retirement-spec-todo.md`。
- `s22-review-remediation-20260822-13` 及所有既有 receipt、rollback、生产证据、execution baseline 和测试 work 目录保持只读。

## 批准基线

- 候选计划：`work-products/plan.md`
- 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-20260823-03/plan.md`
- 批准状态：`APPROVED`
- 批准 receipt：2026-08-23，用户明确批准计划、连续执行 `@spec|@plan|@build auto|@review|@debug|@ship`，并授权 Cloudflare/D1/Pages 发布操作；当前计划已与 create-new 快照逐原始字节一致。
- 批准边界：只执行 SPEC 第 23 节及当前计划的精确任务；删除按钮前动作时确认仍是独立硬门。

## 状态账本

| 任务 | 状态 | 波次 | attempt | 依赖 | 并行 |
|---|---|---:|---|---|---|
| S22-R26 | blocked | 0 | `run-20260823-s22-r26-01` | 计划批准 + `@build auto` | 否 |
| S22-R27 | pending | 1 | `run-20260823-s22-r27-01` | R26 + 动作时确认 | 否 |
| S22-R28 | pending | 2 | `run-20260823-s22-r28-01` | R27 | 否 |
| S22-R29 | pending | 3 | `run-20260823-s22-r29-01` | R26—R28 | 否 |

## 任务清单

- [ ] S22-R26 旧 Token 身份与保护清单冻结
  - 状态：blocked
  - owner：`main-agent:s22_r26`
  - 输出：request schema 在 baseline 创建前失败；未启动、零 Cloudflare 访问、零外部写入；attempt 永久 consumed。

- [ ] S22-R27 动作时确认并删除账户级 `uxuvideo`
  - 状态：pending
  - owner：`main-agent:s22_r27`
  - 输出：一次精确删除、脱敏 evidence、receipt 和唯一 no-replace attempt。

- [ ] S22-R28 删除后生产认证与匿名烟测
  - 状态：pending
  - owner：`main-agent:s22_r28`
  - 输出：生产烟测 evidence、receipt 和唯一 no-replace attempt。

- [ ] S22-R29 脱敏证据与执行账本收口
  - 状态：pending
  - owner：`main-agent:s22_r29`
  - 输出：最终报告、receipt、todo 终态和唯一 no-replace attempt。

任务复选框是显式状态的原子派生镜像：仅 `completed` 使用 `[x]`，其他状态使用 `[ ]`。todo 只由主代理写，不纳入任何 execution-baseline 资源集。

## 当前边界

- R26 因 request 未精确排除 attempt root 而在 baseline 创建前 blocked；不得修改或重用该 request/attempt。
- R27—R29 保持 pending 且未解锁；后续只能由新计划和新任务/attempt 接管。
- R26 只读预检通过后，R27 仍必须在最终删除按钮前取得动作时确认。
- 当前候选不修改业务代码、测试代码、版本、D1、Worker Secret/变量、部署、Pages、其他 Token、commit 或 push。
