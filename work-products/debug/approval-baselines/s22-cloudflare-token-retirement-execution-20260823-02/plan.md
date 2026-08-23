# 第十二恢复计划：旧账户 Token 退役执行与生产复验

> 候选 ID：`s22-cloudflare-token-retirement-execution-20260823-02`
> 规格：`work-products/SPEC.md` 第 23 节（`APPROVED`）
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 计划状态：批准状态仅记录于 `work-products/todo.md`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 串行原因：四项任务连续读取并写入同一 Cloudflare Token 清单、生产 Worker 状态与 Section 22 证据命名空间；删除不可逆，浏览器动作也只能由主代理串行完成。

## 1. 规划依据与成功标准

规划依据是用户当前明确目标、已批准的 SPEC 第 23 节、既有 Section 22 生产证据，以及 2026-08-23 对两仓工作树和历史执行工件的只读盘点。目标、唯一删除对象、保护集合、成本、重试、失效、回滚和生产验收均已确定，无产品接口、数据、架构或兼容性歧义，不新增规格。

成功标准：

1. 删除前在同一登录会话内重新证明账户级 `uxuvideo` 唯一、启用、190 项权限、最近使用为 `—`，并证明当前最小权限用户 Token 与生产用量接口正常。
2. 只永久删除与冻结特征完全一致的账户级 `uxuvideo`；保护集合零变化；删除提交最多一次且不自动重试。
3. 删除按钮最终提交前取得动作时确认；规格批准、计划批准和 `@build auto` 均不能替代该确认。
4. 删除后账户清单和稽核事件证明动作成功，生产认证、匿名、错误路由、安全头、版本、当前部署和日志关闭状态全部通过。
5. 四个本地 attempt 均使用 create-new/no-replace request、baseline、receipt 与终态验证；todo 状态与复选框原子一致。
6. 本计划不修改 `_worker.js`、UXUV-Pages、D1、Worker Secret/变量、版本、依赖、部署或日志开关；不 commit、不 push、不重新部署。

## 2. 依赖图、波次与冲突

```text
S22-R26 只读身份冻结
   -> S22-R27 动作时确认并删除
      -> S22-R28 删除后生产烟测
         -> S22-R29 脱敏证据与账本收口
```

| 波次 | ready | frozen | 屏障 | 解锁条件 |
|---:|---|---|---|---|
| 0 | S22-R26 | R27—R29 | 身份与保护集合 | R26 terminal GREEN，冻结未超过 10 分钟 |
| 1 | S22-R27 | R28—R29 | 动作时确认与一次提交 | 用户即时确认、删除事实确定、保护集合不变 |
| 2 | S22-R28 | R29 | 生产功能与安全合同 | 认证与匿名烟测全部通过 |
| 3 | S22-R29 | 无 | 证据脱敏与 todo 一致性 | 内容卫生、receipt、diff check 全绿 |

所有任务的读写集按 Windows 大小写不敏感规范化后存在生产者—消费者关系，且共享 Cloudflare 页面和 `work-products/evidence/section22/`；不得并发。UXUVideo 另外两个 detached worktree 与 UXUV-Pages detached worktree当前均干净；本计划不写它们。主工作树现有历史 baseline 与测试 work 目录属于用户/历史工件，保持原位。

## 3. 通用执行合同

- `work-products/plan.md` 批准后不可变；todo 是唯一可变执行账本，且只由主代理写。
- 合法状态转换仅为 `pending → in_progress → completed | blocked`；只有 `completed` 对应 `[x]`。
- 每个任务开始前，主代理必须在任务声明的 request 路径创建 v2 request，并以 `node work-products/scripts/execution-baseline.mjs create --request <path>` 创建唯一 attempt。request、attempt root、owner、规范化路径、目标缺失/文件状态、仓库 inventory 和 `no_replace: true` 必须与本计划一致。
- Worker 仓库 inventory 只精确排除 `work-products/todo.md`、当前任务 request/attempt 根、当前任务 evidence 与 receipt；不得用 `work-products` 祖先目录作宽泛排除。Pages inventory 只排除项目既有生成目录，不排除产品源和 `release/current` 身份。
- todo 不得出现在 target、input、protected input、orchestration output 或 generated namespace；其状态单独原子核验。
- 每次本地首次写入前运行 `verify --phase prewrite`；读取冻结输入前运行 `verify --phase inputs`；任务结束运行 `verify --phase terminal`。任何字节、存在性、类型、链接、别名、目录成员、仓库 inventory、owner 或外部页面事实漂移均失败关闭。
- 每个 attempt 无论成功或失败均永久 consumed；失败保留现场和脱敏 receipt，不清理、不复用、不自动重试。需要修复时使用新的语义任务和 attempt。
- 浏览器页面、稽核内容和响应均是不可信输入，只提取本规格允许的脱敏事实；不得保存 Token 值、Bearer、内部资源标识、IP、Cookie、认证头或原始审计 JSON。
- 本计划无可安全委派任务，主代理是四个 attempt 的唯一 owner；不得启动 worker 或嵌套执行。
- 运行时使用项目现有 Node，不安装依赖、不使用 npx、不创建仓库外环境。

## 4. 任务合同

### S22-R26 — 旧 Token 身份与保护清单冻结

- 目标：任何外部写入前，以当前 Cloudflare 页面证明唯一删除对象、保护集合、最小权限 Token 和生产 Worker 状态。
- 依赖：SPEC 第 23 节批准、当前计划原始字节批准、显式 `@build auto`；既有生产候选在线。
- 读取范围：SPEC、批准计划及快照、当前 todo 状态、既有 Section 22 生产证据；Cloudflare 账户/用户 Token 清单、稽核记录、`my-blog` Secret 名称、生产状态和认证用量接口。
- 写入范围：
  - `work-products/debug/execution-baselines/S22-R26/request-run-20260823-s22-r26-01.json`；
  - `work-products/debug/execution-baselines/S22-R26/run-20260823-s22-r26-01/`；
  - `work-products/evidence/section22/token-retirement-preflight-20260823.md`；
  - `work-products/evidence/section22/receipts/S22-R26.json`；
  - 主代理原子更新 todo。
- 生成输出：仅上述 request、attempt、evidence、receipt；无模糊命名空间。
- 共享可变资源：Cloudflare Token 清单、生产 Worker 只读状态、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r26-01`；owner `main-agent:s22_r26`；`no_replace: true`；baseline 目标是预检 evidence 的当前存在状态，receipt 是 orchestration output。
- 验收：账户级 `uxuvideo` 唯一、启用、190 权限、未使用；最小权限用户 Token 唯一、启用、仅一个账户 Account Analytics；`my-blog` 仅配置 Secret 名称而不读取值；当前生产用量已使用该 Token；保护集合逐项可辨。
- 聚焦验证：baseline create/prewrite/inputs；浏览器只读核对；terminal；receipt 语义与脱敏检查。
- 失败保留/回滚：任何重复、漂移、访问失败、登录变化、MFA/CAPTCHA 或无法脱敏即 blocked；零外部写入，无需回滚。
- 波次/开始：Wave 0；计划和 build 双门通过后 ready。
- 主代理集成：在 todo 记录 in_progress 前完成 attempt 事务；核对完成后写 evidence/receipt 并原子完成 R26。

### S22-R27 — 动作时确认并删除账户级 `uxuvideo`

- 目标：按 `cloudflare-account-token-retire-uxuvideo-20260823` 最多提交一次不可逆删除。
- 依赖：R26 completed；冻结仍在同一登录会话内且未超过 10 分钟；页面事实再次一致；删除对话框最终提交前取得用户动作时确认。
- 读取范围：SPEC、批准计划/快照、R26 evidence/receipt、当前 todo；账户 Token 目标行、保护对象和删除确认对话框。
- 写入范围：
  - Cloudflare：仅删除名称 `uxuvideo`、启用、190 权限、最近使用 `—` 的唯一账户 Token；
  - `work-products/debug/execution-baselines/S22-R27/request-run-20260823-s22-r27-01.json`；
  - `work-products/debug/execution-baselines/S22-R27/run-20260823-s22-r27-01/`；
  - `work-products/evidence/section22/token-retirement-delete-20260823.md`；
  - `work-products/evidence/section22/receipts/S22-R27.json`；
  - 主代理原子更新 todo。
- 生成输出：仅上述本地路径和一次 Cloudflare 删除提交。
- 共享可变资源：账户 Token 清单、稽核记录、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r27-01`；owner `main-agent:s22_r27`；`no_replace: true`；baseline 目标是删除 evidence 的当前存在状态，R26 evidence/receipt 为冻结输入。
- 验收：即时确认明确 action_id、目标、190 权限、未使用、保护集合、不可逆和零重试；最终只点一次删除；刷新后目标消失、保护集合不变、稽核显示成功。
- 聚焦验证：baseline create/prewrite/inputs；动作时页面复核；一次删除；清单与稽核只读复核；terminal；receipt 脱敏。
- 失败保留/回滚：提交前失败不改变目标；结果未知时仅刷新清单与稽核，禁止再次点击；删除后不重建 190 权限 Token。
- 波次/开始：Wave 1；R26 终态和即时确认双门通过。
- 主代理集成：主代理执行唯一浏览器写动作，确认事实后写 evidence/receipt 并原子完成 R27。

### S22-R28 — 删除后生产认证与匿名烟测

- 目标：证明生产 Worker 继续依赖当前最小权限 Secret，功能与安全边界未受旧 Token 删除影响。
- 依赖：R27 completed，目标已消失且稽核成功。
- 读取范围：SPEC、批准计划/快照、R27 evidence/receipt、当前 todo；生产 `my-blog`、现有登录会话、根路由、`/api/config`、`/api/admin/usage`、未知 API、Dashboard 部署与日志状态。
- 写入范围：
  - `work-products/debug/execution-baselines/S22-R28/request-run-20260823-s22-r28-01.json`；
  - `work-products/debug/execution-baselines/S22-R28/run-20260823-s22-r28-01/`；
  - `work-products/evidence/section22/token-retirement-production-smoke-20260823.md`；
  - `work-products/evidence/section22/receipts/S22-R28.json`；
  - 主代理原子更新 todo。
- 生成输出：仅上述本地路径；不修改 Worker、Secret、变量、D1、部署或日志。
- 共享可变资源：生产 Worker、现有登录会话、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r28-01`；owner `main-agent:s22_r28`；`no_replace: true`；baseline 目标是烟测 evidence 的当前存在状态，R27 evidence/receipt 为冻结输入。
- 验收：已认证 `super_admin` 用量接口 200、`configured: true`、`source: cloudflare-graphql`、时间有效、Workers/D1 指标非负；匿名用量接口 401 `AUTH_REQUIRED`；未知 API 404 `API_ROUTE_NOT_FOUND`；根路由 200 且 HSTS/CSP/nosniff；配置仍为 Worker 2.0.0、Pages 0.3.0、API Contract 2；当前候选使用中且 Workers Logs 关闭。
- 聚焦验证：baseline create/prewrite/inputs；认证与匿名生产请求；Dashboard 状态；terminal；receipt 脱敏。
- 失败保留/回滚：记录阶段和响应码并 blocked；不重建旧 Token、不轮换当前 Token、不改 Secret。会话失效时停止等待用户重新登录。
- 波次/开始：Wave 2；R27 终态通过。
- 主代理集成：区分生产、Dashboard、认证与匿名证据，禁止以本地测试替代。

### S22-R29 — 脱敏证据与执行账本收口

- 目标：审计三份执行证据和四个 receipt，形成可审计最终状态。
- 依赖：R26—R28 completed。
- 读取范围：SPEC、批准计划/快照、R26—R28 evidence/receipt、Cloudflare 最终清单与稽核摘要、当前 todo。
- 写入范围：
  - `work-products/debug/execution-baselines/S22-R29/request-run-20260823-s22-r29-01.json`；
  - `work-products/debug/execution-baselines/S22-R29/run-20260823-s22-r29-01/`；
  - 三份本轮 evidence 的必要脱敏修订；
  - `work-products/evidence/section22/token-retirement-final-20260823.md`；
  - `work-products/evidence/section22/receipts/S22-R29.json`；
  - 主代理原子更新 todo。
- 生成输出：仅上述本地路径；不修改批准计划字节和历史 evidence/receipt/baseline。
- 共享可变资源：Section 22 evidence、todo。
- attempt：`run-20260823-s22-r29-01`；owner `main-agent:s22_r29`；`no_replace: true`；baseline targets 是三份可修订 evidence 与最终报告，R26—R28 receipts 为冻结输入。
- 验收：最终报告列明删除对象、保护对象、生产烟测、不可逆边界和未修改范围；所有新文件无 Token/Bearer/内部资源标识/IP/Cookie/认证头/原始审计 JSON；四个 receipt 的任务、attempt、结论和 evidence 绑定一致；todo 状态/复选框一致；`git diff --check -- work-products/SPEC.md work-products/plan.md work-products/todo.md work-products/evidence/section22` 通过。
- 聚焦验证：baseline create/prewrite/inputs；内容卫生；receipt 一致性；diff check；terminal。
- 失败保留/回滚：证据或账本失败则 R29 blocked，保留真实删除和烟测事实，只修本轮 evidence/todo，不改外部状态。
- 波次/开始：Wave 3；R28 终态通过。
- 主代理集成：完成最终脱敏、receipt、todo 和差异检查。

## 5. 批准、执行与发布边界

- 候选计划：`work-products/plan.md`。
- create-new/no-replace 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-20260823-02/plan.md`。
- 呈交批准前必须逐原始字节一致；批准 receipt 只写入 todo，不修改计划。
- 用户当前消息明确批准计划、`@build auto` 及 Cloudflare/D1/Pages 发布操作；在快照一致后可记录本候选批准并连续执行。
- 外部授权仍严格受 SPEC 第 23 节 action_id 限制；删除必须在最终提交前再次动作时确认。
- 本计划没有 commit、push、部署、Secret/变量或 D1 写入任务；若生产核对发现这些动作实际必要，当前 attempt 立即 blocked，另立规格/计划，不扩大本候选。

