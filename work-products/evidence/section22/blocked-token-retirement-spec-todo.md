# 执行清单：旧账户 Token 退役与生产复验

> 状态：BLOCKED / AWAITING_SPEC_APPROVAL
> 候选 ID：`s22-cloudflare-token-retirement-20260823-01`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：仅修订规格与规划工件；不执行网络写入、Token 删除、Secret 修改、commit、push 或部署

## 冻结历史

- `s22-review-remediation-20260822-13` 已完成，其批准快照、receipt、rollback 与生产发布证据保持只读，不因本后续计划覆盖。
- 已存在的未跟踪 execution baseline 与测试 work 目录属于历史/用户工件，本计划不清理、不移动、不纳入候选。

## 批准基线

- 候选计划：`work-products/plan.md`
- 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-20260823-01/plan.md`
- 批准状态：`pending`
- 批准 receipt：无
- 审批说明：用户于 2026-08-23 请求批准当前计划并解决阻塞；因已批准 SPEC 第 22.10 节明确排除 Token 创建/轮换与远程清理，当前计划不能记录为可执行批准。

## 当前阻塞

- `work-products/SPEC.md` 第 23 节已建立精确动作授权候选 `cloudflare-token-retirement-spec-20260823-01`，当前为 `PENDING`。
- 第 23 节获明确批准前，计划不得引用高风险 `action_id`，也不得创建删除动作的执行尝试。
- 规格获批后必须替换当前计划候选，补齐每任务 create-new/no-replace attempt、request、baseline 与 receipt 根并创建新的批准快照；当前计划及其快照保留为未执行历史。

## 状态账本

| 任务 | 状态 | 波次 | 依赖 | 并行 |
|---|---|---:|---|---|
| S22-R26 | pending | 0 | 计划批准 + 显式 `@uxu-code:build` | 否 |
| S22-R27 | pending | 1 | R26 + 动作时确认 | 否 |
| S22-R28 | pending | 2 | R27 | 否 |
| S22-R29 | pending | 3 | R26—R28 | 否 |

## 任务清单

- [ ] S22-R26 旧 Token 身份与保护清单冻结
  - 状态：pending
  - 输出：脱敏预检证据；任何身份漂移即 blocked，零外部写入。

- [ ] S22-R27 动作时确认并删除账户级 `uxuvideo`
  - 状态：pending
  - 输出：仅删除目标的清单与稽核摘要；删除前必须再次确认。

- [ ] S22-R28 删除后生产认证与匿名烟测
  - 状态：pending
  - 输出：用量、认证、错误路由、安全头、版本、部署与日志开关证据。

- [ ] S22-R29 脱敏证据与执行账本收口
  - 状态：pending
  - 输出：最终报告与 todo 原子终态。

任务复选框是显式状态的原子派生镜像：仅 `completed` 使用 `[x]`，`pending`、`in_progress`、`blocked` 均使用 `[ ]`。

## 当前边界

- 当前候选因规格冲突不可批准，所有任务保持 `pending`，未创建任何执行尝试。
- 计划批准不自动调用 `@uxu-code:build`，也不替代 Cloudflare 删除动作时确认。
- 不修改业务代码、测试代码、版本、D1、Worker Secret/变量、生产部署或其他 Token。
