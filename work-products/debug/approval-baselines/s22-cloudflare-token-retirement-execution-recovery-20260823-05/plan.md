# 第十四恢复计划：旧账户 Token 退役 inventory 隔离修复

> 候选 ID：`s22-cloudflare-token-retirement-execution-recovery-20260823-05`
> 规格：`work-products/SPEC.md` 第 23 节（`APPROVED`）
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 计划状态：批准仅记录于 `work-products/todo.md`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 串行原因：四项任务共享 Cloudflare Token 清单、生产 Worker 状态和 Section 22 evidence；删除不可逆，浏览器动作只能由主代理串行执行。

## 1. 依据、修复和成功标准

- SPEC 第 23 节已批准并完整冻结目标、唯一删除对象、保护集合、成本、一次提交、失效、重试、回滚和生产验收。
- R26 因缺少精确 attempt-root exclusion 在 baseline 前 blocked；R30 修复该项后，又因两个保留的历史嵌套 checkout 目录项进入 Git inventory 而在 baseline 前 blocked。两次均未创建 baseline、未访问 Cloudflare、零外部写入，request/receipt 保持只读。
- 本计划使用全新 R34—R37，仅补足 inventory 隔离：精确排除 `work-products/tests/work/s22/UXUV-Pages` 与 `work-products/tests/work/s22/UXUVideo`，并在 baseline 前扫描剩余 inventory 的规范路径和常规文件类型。
- 成功终态：只删除精确旧账户 Token，保护集合不变；生产认证/匿名/版本/安全合同全绿；R34—R37 request/baseline/evidence/receipt 与 todo 全部一致。
- 不修改 `_worker.js`、UXUV-Pages、D1、Worker Secret/变量、版本、依赖、部署、日志、其他 Token、Git 提交或远端分支。

## 2. 任务图、波次与冲突

```text
S22-R34 身份冻结
   -> S22-R35 动作时确认与删除
      -> S22-R36 生产烟测
         -> S22-R37 证据/账本收口
```

| 波次 | ready | frozen | 屏障 | 解锁 |
|---:|---|---|---|---|
| 0 | R34 | R35—R37 | inventory + baseline + 身份冻结 | R34 terminal GREEN，冻结未超 10 分钟 |
| 1 | R35 | R36—R37 | 即时确认 + 一次删除 | 删除事实确定且保护集合不变 |
| 2 | R36 | R37 | 生产功能/安全 | 全部烟测通过 |
| 3 | R37 | 无 | 脱敏/receipt/todo | 内容卫生、terminal、diff check 全绿 |

任务存在严格生产者—消费者依赖，且共享同一外部账户和 evidence 命名空间，禁止并行。主代理是唯一 owner/todo writer，不启动 worker。其他 UXUVideo/UXUV-Pages worktree 全部不在写集。

## 3. 通用执行合同

1. `work-products/plan.md` 获批后不可变；todo 状态仅 `pending → in_progress → completed | blocked`，只有 completed 对应 `[x]`。
2. 每个任务使用全新 v2 request、attempt ID、owner 与 `no_replace: true`。request 创建后、create 之前依次执行：
   - 只读 Git inventory 扫描：排除声明项后不得存在空、`.`、`..`、尾随 `/`、绝对路径、重复大小写别名或非常规文件；
   - `node work-products/scripts/execution-baseline.mjs fingerprint --request <request> --set targets`；
   - 只有两门全绿才运行 `create`。
3. Worker repository exclusion 必须同时逐项包含：
   - `work-products/todo.md`；
   - 当前任务根；
   - 当前精确 attempt root；
   - 当前 evidence/receipt；
   - `work-products/tests/work/s22/UXUV-Pages`；
   - `work-products/tests/work/s22/UXUVideo`。
   禁止以 `work-products` 或其他宽泛祖先替代。
4. todo 不进入 target/input/protected/orchestration/generated；状态单独原子验证。历史嵌套 checkout 只排除 inventory，保持原位且不修改。
5. create 后先 `verify --phase prewrite`，读取冻结输入前 `verify --phase inputs`，任务结束 `verify --phase terminal`。
6. request/attempt/receipt 成功或失败都永久 consumed；任一字节、存在性、类型、链接、别名、目录成员、inventory、owner 或页面事实漂移立即 blocked，不清理、不覆盖、不重试。
7. 浏览器只保留允许的脱敏事实；禁止保存 Token 值、Bearer、内部资源标识、IP、Cookie、认证头或原始审计 JSON。
8. 使用现有 Node v20.19.2，不安装依赖、不用 npx、不创建仓库外环境。

## 4. 任务合同

### S22-R34 — 身份与保护清单冻结

- 目标：任何外部写入前，证明唯一删除对象、保护集合、最小权限 Token 和生产用量状态。
- 依赖：SPEC/计划批准、显式 `@build auto`；R26/R30 历史只读。
- 读取：SPEC、批准计划/快照、R26/R30 request/debug/receipt、Section 22 发布证据；Cloudflare 账户/用户 Token 表、稽核、`my-blog` Secret 名称与生产状态。
- 写入：`work-products/debug/execution-baselines/S22-R34/request-run-20260823-s22-r34-01.json`、`work-products/debug/execution-baselines/S22-R34/run-20260823-s22-r34-01/`、`work-products/evidence/section22/token-retirement-preflight-20260823.md`、`work-products/evidence/section22/receipts/S22-R34.json`、todo。
- 生成：仅上述精确路径；无生成命名空间。
- 共享资源：Cloudflare Token 表、生产 Worker 只读状态、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r34-01`；owner `main-agent:s22_r34`；preflight evidence 为 target，receipt 为 orchestration output；任务根、精确 attempt root 与两个嵌套 checkout 均精确排除。
- 验收：`uxuvideo` 唯一、启用、190 权限、未使用；最小权限用户 Token 唯一、启用、仅一个账户 Account Analytics；`my-blog` Secret 名称与认证用量正常；保护集合逐项可辨。
- 验证：inventory scan → fingerprint → create → prewrite/inputs → 浏览器只读核对 → terminal → receipt 脱敏。
- 失败/回滚：重复、漂移、访问失败、登录变化、MFA/CAPTCHA 或脱敏失败即 blocked；零外部写入。
- 波次/开始：Wave 0，计划/build 双门通过。
- 主代理：attempt 事务完成后才置 in_progress；核对后写 evidence/receipt 并原子完成。

### S22-R35 — 动作时确认并删除账户级 `uxuvideo`

- 目标：按 action_id 最多一次永久删除冻结的唯一旧 Token。
- 依赖：R34 completed；同一会话、冻结未超 10 分钟、页面事实一致；最终按钮前即时确认。
- 读取：SPEC、批准计划/快照、R34 evidence/receipt、目标行、保护集合、删除对话框。
- 写入：Cloudflare 仅删除精确 `uxuvideo`；`work-products/debug/execution-baselines/S22-R35/request-run-20260823-s22-r35-01.json`、`work-products/debug/execution-baselines/S22-R35/run-20260823-s22-r35-01/`、`work-products/evidence/section22/token-retirement-delete-20260823.md`、`work-products/evidence/section22/receipts/S22-R35.json`、todo。
- 生成：上述路径与最多一次删除提交。
- 共享资源：Token 表、稽核、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r35-01`；owner `main-agent:s22_r35`；delete evidence 为 target，R34 evidence/receipt 为 frozen inputs；同样应用全部精确 exclusions。
- 验收：即时确认含 action_id、名称、190 权限、未使用、保护集合、不可逆、零重试；只点一次删除；目标消失、保护集合不变、稽核成功。
- 验证：inventory/fingerprint/create/prewrite/inputs → 页面复核 → 一次删除 → 清单/稽核 → terminal → receipt。
- 失败/回滚：提交前零变化；结果未知只读复核，不再点击；删除后不重建过宽 Token。
- 波次/开始：Wave 1，R34 GREEN 与即时确认。
- 主代理：执行唯一浏览器写动作并记录真实终态。

### S22-R36 — 删除后生产认证与匿名烟测

- 目标：证明生产继续使用当前最小权限 Secret，功能和安全边界未受影响。
- 依赖：R35 completed，目标消失且稽核成功。
- 读取：SPEC、批准计划/快照、R35 evidence/receipt；生产 `my-blog`、登录会话、`/`、`/api/config`、`/api/admin/usage`、未知 API、Dashboard 部署/日志。
- 写入：`work-products/debug/execution-baselines/S22-R36/request-run-20260823-s22-r36-01.json`、`work-products/debug/execution-baselines/S22-R36/run-20260823-s22-r36-01/`、`work-products/evidence/section22/token-retirement-production-smoke-20260823.md`、`work-products/evidence/section22/receipts/S22-R36.json`、todo。
- 生成：仅上述本地路径；不改远端配置。
- 共享资源：生产 Worker、登录会话、Section 22 evidence、todo。
- attempt：`run-20260823-s22-r36-01`；owner `main-agent:s22_r36`；smoke evidence 为 target，R35 evidence/receipt 为 frozen inputs；应用全部精确 exclusions。
- 验收：认证用量 200、`configured: true`、`source: cloudflare-graphql`、时间有效、Workers/D1 非负；匿名 401 `AUTH_REQUIRED`；未知 API 404 `API_ROUTE_NOT_FOUND`；根 200 且 HSTS/CSP/nosniff；Worker 2.0.0、Pages 0.3.0、API Contract 2；当前候选使用中、Workers Logs 关闭。
- 验证：inventory/fingerprint/create/prewrite/inputs → 认证/匿名请求 → Dashboard → terminal → receipt。
- 失败/回滚：blocked 并记录阶段/响应码；不重建旧 Token、不轮换当前 Token、不改 Secret；会话失效等待用户。
- 波次/开始：Wave 2，R35 GREEN。
- 主代理：区分生产、Dashboard、认证和匿名证据。

### S22-R37 — 脱敏证据与账本收口

- 目标：审计 R34—R36 evidence/receipt 并形成最终可审计状态。
- 依赖：R34—R36 completed。
- 读取：SPEC、批准计划/快照、R34—R36 evidence/receipt、最终 Token 表/稽核摘要、todo。
- 写入：`work-products/debug/execution-baselines/S22-R37/request-run-20260823-s22-r37-01.json`、`work-products/debug/execution-baselines/S22-R37/run-20260823-s22-r37-01/`、三份本轮 evidence 的必要脱敏修订、`work-products/evidence/section22/token-retirement-final-20260823.md`、`work-products/evidence/section22/receipts/S22-R37.json`、todo。
- 生成：仅上述路径；历史工件/批准计划只读。
- 共享资源：Section 22 evidence、todo。
- attempt：`run-20260823-s22-r37-01`；owner `main-agent:s22_r37`；三份 evidence 与最终报告为 targets，R34—R36 receipts 为 frozen inputs；应用全部精确 exclusions。
- 验收：报告列出删除对象、保护对象、烟测、不可逆边界和未修改范围；新文件无敏感内容；receipt 身份/结论/evidence 一致；todo 镜像一致；`git diff --check -- work-products/SPEC.md work-products/plan.md work-products/todo.md work-products/evidence/section22` 通过。
- 验证：inventory/fingerprint/create/prewrite/inputs → 内容卫生/receipt/diff → terminal。
- 失败/回滚：R37 blocked，保留真实删除/烟测，只修本轮 evidence/todo。
- 波次/开始：Wave 3，R36 GREEN。
- 主代理：最终脱敏、receipt、todo 与差异检查。

## 5. 批准与外部边界

- 候选：`work-products/plan.md`。
- no-replace 批准快照：`work-products/debug/approval-baselines/s22-cloudflare-token-retirement-execution-recovery-20260823-05/plan.md`。
- 原始字节一致后，批准 receipt 只写 todo。
- 用户当前消息明确批准计划、`@build auto` 和 Cloudflare/D1/Pages 发布操作，可在合同全绿后连续执行。
- 外部动作仅限 SPEC 第 23 节 action_id；最终删除仍需动作时确认。
- 若实际需要部署、改 Secret/变量、写 D1、commit 或 push，立即 blocked 并另立规格/计划。
