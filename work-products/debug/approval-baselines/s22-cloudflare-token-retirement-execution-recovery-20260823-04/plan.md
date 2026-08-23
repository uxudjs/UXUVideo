# 第十三恢复计划：旧账户 Token 退役执行合同修复

> 候选 ID：`s22-cloudflare-token-retirement-execution-recovery-20260823-04`
> 规格：`work-products/SPEC.md` 第 23 节（`APPROVED`）
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 计划状态：批准状态仅记录于 `work-products/todo.md`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 串行原因：任务连续读写同一 Cloudflare Token 清单、生产 Worker 状态和 Section 22 证据；删除不可逆，且浏览器动作必须由主代理串行完成。

## 1. 恢复依据与成功标准

- 已批准 SPEC 第 23 节完整定义目标、唯一删除对象、保护集合、零成本、一次提交、失效、重试、回滚和生产验收。
- S22-R26 在 baseline 创建前被 v2 工具拒绝：request 只排除了任务父目录，未同时精确排除 attempt root。baseline、manifest、浏览器访问和外部写入均未发生；原 request 与 blocked receipt 保持只读。
- 本计划只修复执行隔离合同并使用全新任务/attempt；产品、外部动作和验收范围不变。
- 成功终态：唯一旧账户 Token 被精确删除，保护集合不变，生产认证/匿名/版本/安全合同全绿，四个新 attempt 与脱敏 evidence/receipt 完整，todo 原子完成。
- 不修改 `_worker.js`、UXUV-Pages、D1、Worker Secret/变量、版本、依赖、部署或日志；不 commit、不 push、不重新部署。

## 2. 依赖图、波次与所有权

```text
S22-R30 身份冻结
   -> S22-R31 动作时确认与删除
      -> S22-R32 生产烟测
         -> S22-R33 证据与账本收口
```

| 波次 | ready | frozen | 屏障 | 解锁条件 |
|---:|---|---|---|---|
| 0 | S22-R30 | R31—R33 | request/baseline + 身份冻结 | R30 terminal GREEN，冻结未超过 10 分钟 |
| 1 | S22-R31 | R32—R33 | 动作时确认 + 一次删除 | 即时确认、删除事实确定、保护集合不变 |
| 2 | S22-R32 | R33 | 生产功能与安全合同 | 所有生产烟测通过 |
| 3 | S22-R33 | 无 | 脱敏、receipt、todo | 内容卫生、terminal、diff check 全绿 |

四项任务共享 Cloudflare 页面与 `work-products/evidence/section22/`，并构成生产者—消费者链，全部不得并行。主代理是唯一 owner 和 todo writer；不得启动 worker。UXUVideo 两个 detached worktree、UXUV-Pages 主/ detached worktree均不在写集。

## 3. 修复后的通用执行合同

1. `work-products/plan.md` 获批后不可变；todo 状态转换仅为 `pending → in_progress → completed | blocked`，只有 completed 对应 `[x]`。
2. 每个任务使用新的 v2 request、语义 attempt ID、owner 和 `no_replace: true`。request 创建后先运行：
   - `node work-products/scripts/execution-baseline.mjs fingerprint --request <request> --set targets`；
   - 只有 schema、路径、资源冲突和 repository exclusion 全部通过才允许 `create`。
3. Worker repository `exclude` 必须同时逐项列出：
   - 精确 `work-products/todo.md`；
   - 当前任务根 `work-products/debug/execution-baselines/<task>`；
   - 当前精确 attempt root `work-products/debug/execution-baselines/<task>/<attempt>`；
   - 当前任务 evidence 与 receipt。
   禁止用任务根或 `work-products` 祖先目录替代精确 attempt root。
4. todo 不得出现在 target、input、protected input、orchestration output 或 generated namespace；其状态单独原子验证。
5. `create` 成功后、首次本地写入前运行 `verify --phase prewrite`；读取冻结输入前运行 `verify --phase inputs`；任务结束运行 `verify --phase terminal`。
6. request/attempt/receipt 无论成功或失败都永久 consumed；任何字节、存在性、类型、链接、别名、目录成员、inventory、owner 或页面事实漂移立即 blocked，不清理、不覆盖、不重试同一 ID。
7. 浏览器事实只保留脱敏摘要；不得保存 Token 值、Bearer、内部资源标识、IP、Cookie、认证头或原始审计 JSON。
8. 使用项目现有 Node v20.19.2，不安装依赖、不用 npx、不创建仓库外环境。

## 4. 任务合同

### S22-R30 — 旧 Token 身份与保护清单冻结

- 目标：任何外部写入前重新证明唯一删除对象、保护集合、最小权限 Token 与生产用量状态。
- 依赖：SPEC/计划批准和显式 `@build auto`；R26 blocked evidence 保持只读。
- 读取范围：SPEC、批准计划/快照、R26 request/debug/receipt、Section 22 当前发布证据；Cloudflare 账户/用户 Token 表、稽核、`my-blog` Secret 名称与生产状态。
- 写入范围：`work-products/debug/execution-baselines/S22-R30/request-run-20260823-s22-r30-01.json`、`work-products/debug/execution-baselines/S22-R30/run-20260823-s22-r30-01/`、`work-products/evidence/section22/token-retirement-preflight-20260823.md`、`work-products/evidence/section22/receipts/S22-R30.json`、todo。
- 生成输出：仅上述精确路径；无生成命名空间。
- 共享资源：Cloudflare Token 表、生产 Worker 只读状态、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r30-01`；owner `main-agent:s22_r30`；target 为预检 evidence，receipt 为 orchestration output；repository exclude 必须同时含 S22-R30 任务根与精确 attempt root。
- 验收：账户级 `uxuvideo` 唯一、启用、190 权限、未使用；当前最小权限用户 Token 唯一、启用、仅一个账户 Account Analytics；`my-blog` 配置预期 Secret 名称且认证用量正常；保护集合逐项可辨。
- 聚焦验证：request fingerprint → create → prewrite/inputs → 浏览器只读核对 → terminal → receipt 脱敏检查。
- 失败/回滚：重复、漂移、访问失败、登录变化、MFA/CAPTCHA 或无法脱敏即 blocked；零外部写入。
- 波次/开始：Wave 0，计划/build 双门通过。
- 主代理集成：完成 attempt 事务后才写 todo in_progress；核对后写 evidence/receipt 并原子完成。

### S22-R31 — 动作时确认并删除账户级 `uxuvideo`

- 目标：按 action_id 最多一次永久删除冻结的唯一旧账户 Token。
- 依赖：R30 completed；同一登录会话、冻结未超过 10 分钟、页面事实再次一致；最终按钮前用户即时确认。
- 读取范围：SPEC、批准计划/快照、R30 evidence/receipt、目标行、保护集合、删除对话框。
- 写入范围：Cloudflare 仅删除精确 `uxuvideo`；`work-products/debug/execution-baselines/S22-R31/request-run-20260823-s22-r31-01.json`、`work-products/debug/execution-baselines/S22-R31/run-20260823-s22-r31-01/`、`work-products/evidence/section22/token-retirement-delete-20260823.md`、`work-products/evidence/section22/receipts/S22-R31.json`、todo。
- 生成输出：上述路径与最多一次删除提交。
- 共享资源：账户 Token 表、稽核、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r31-01`；owner `main-agent:s22_r31`；target 为删除 evidence，R30 evidence/receipt 为 frozen input；任务根与精确 attempt root 均列入 exclude。
- 验收：即时确认包含 action_id、名称、190 权限、未使用、保护集合、不可逆和零重试；只点一次删除；刷新后目标消失、保护集合不变、稽核成功。
- 聚焦验证：fingerprint/create/prewrite/inputs；页面复核；一次删除；清单/稽核复核；terminal；receipt 脱敏。
- 失败/回滚：提交前零变化；结果未知只读复核，不再次点击；删除后不重建 190 权限 Token。
- 波次/开始：Wave 1，R30 GREEN 与即时确认。
- 主代理集成：主代理执行唯一浏览器写动作并原子记录真实终态。

### S22-R32 — 删除后生产认证与匿名烟测

- 目标：证明生产继续依赖当前最小权限 Secret，功能与安全边界未受影响。
- 依赖：R31 completed，目标消失且稽核成功。
- 读取范围：SPEC、批准计划/快照、R31 evidence/receipt；生产 `my-blog`、登录会话、`/`、`/api/config`、`/api/admin/usage`、未知 API、Dashboard 部署/日志。
- 写入范围：`work-products/debug/execution-baselines/S22-R32/request-run-20260823-s22-r32-01.json`、`work-products/debug/execution-baselines/S22-R32/run-20260823-s22-r32-01/`、`work-products/evidence/section22/token-retirement-production-smoke-20260823.md`、`work-products/evidence/section22/receipts/S22-R32.json`、todo。
- 生成输出：仅上述本地路径；不改远端配置。
- 共享资源：生产 Worker、现有登录会话、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r32-01`；owner `main-agent:s22_r32`；target 为烟测 evidence，R31 evidence/receipt 为 frozen input；任务根与精确 attempt root均列入 exclude。
- 验收：认证用量 200、`configured: true`、`source: cloudflare-graphql`、时间有效、Workers/D1 非负；匿名用量 401 `AUTH_REQUIRED`；未知 API 404 `API_ROUTE_NOT_FOUND`；根 200 且 HSTS/CSP/nosniff；配置为 Worker 2.0.0、Pages 0.3.0、API Contract 2；当前候选使用中且 Workers Logs 关闭。
- 聚焦验证：fingerprint/create/prewrite/inputs；认证/匿名生产请求；Dashboard；terminal；receipt 脱敏。
- 失败/回滚：blocked 并记录阶段/响应码；不重建旧 Token、不轮换当前 Token、不改 Secret。登录失效时等待用户。
- 波次/开始：Wave 2，R31 GREEN。
- 主代理集成：严格区分生产、Dashboard、认证和匿名证据。

### S22-R33 — 脱敏证据与执行账本收口

- 目标：审计 R30—R32 evidence/receipt 并形成最终可审计状态。
- 依赖：R30—R32 completed。
- 读取范围：SPEC、批准计划/快照、R30—R32 evidence/receipt、最终 Token 表/稽核摘要、todo。
- 写入范围：`work-products/debug/execution-baselines/S22-R33/request-run-20260823-s22-r33-01.json`、`work-products/debug/execution-baselines/S22-R33/run-20260823-s22-r33-01/`、三份本轮 evidence 的必要脱敏修订、`work-products/evidence/section22/token-retirement-final-20260823.md`、`work-products/evidence/section22/receipts/S22-R33.json`、todo。
- 生成输出：仅上述路径；历史工件和批准计划只读。
- 共享资源：Section 22 evidence、todo。
- attempt：`run-20260823-s22-r33-01`；owner `main-agent:s22_r33`；targets 为三份可修订 evidence 与最终报告，R30—R32 receipts 为 frozen inputs；任务根与精确 attempt root 均列入 exclude。
- 验收：最终报告列出删除对象、保护对象、烟测、不可逆边界和未修改范围；新文件无敏感内容；receipts 的 task/attempt/结论/evidence 一致；todo 镜像一致；`git diff --check -- work-products/SPEC.md work-products/plan.md work-products/todo.md work-products/evidence/section22` 通过。
- 聚焦验证：fingerprint/create/prewrite/inputs；内容卫生；receipt 一致性；diff check；terminal。
- 失败/回滚：R33 blocked，保留真实删除/烟测，只修本轮 evidence/todo。
- 波次/开始：Wave 3，R32 GREEN。
- 主代理集成：最终脱敏、receipt、todo 与差异检查。

## 5. 批准与外部边界

- 候选：`work-products/plan.md`。
- create-new/no-replace 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-recovery-20260823-04/plan.md`。
- 当前计划与快照逐原始字节一致后，批准 receipt 只写 todo。
- 用户当前消息明确批准计划、`@build auto` 以及 Cloudflare/D1/Pages 发布操作，可在合同自检通过后连续执行。
- 外部动作严格受 SPEC 第 23 节 action_id 限制；删除按钮前仍必须动作时确认。
- 若核对发现必须部署、改 Secret/变量、写 D1、commit 或 push，当前计划立即 blocked，另立规格/计划。
