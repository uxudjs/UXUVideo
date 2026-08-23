# Section 22 旧账户 Token 退役：保护发布身份恢复执行计划

> 候选 ID：`s22-cloudflare-token-retirement-protected-release-recovery-20260823-06`
> 规格：`cloudflare-token-retirement-spec-20260823-01` / `APPROVED`
> 批准状态：`APPROVED`
> 精确动作：`cloudflare-account-token-retire-uxuvideo-20260823`
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 当前授权：用户已批准计划、连续 `@spec|@plan|@build auto|@review|@debug|@ship` 及 Cloudflare/D1/Pages 发布操作；最终删除按钮仍受动作时确认硬门约束

## 1. 恢复依据与成功标准

- R34 已完成目标、保护集合、最小权限用户 Token、Worker Secret 键名与生产用量只读冻结。
- R35 已创建 baseline，但等待确认期间执行本地 `release:build`，重建了被声明为保护输入的 Pages `release/current`。收到动作时确认后的重验因此 fail-closed；删除提交和外部写入均为 0。
- R35 request、manifest、evidence、receipt、todo 快照与 attempt 永久只读；不恢复旧生成字节、不修补、不重跑。
- 当前 Pages release 已通过只读终审：Worker 2.0.0、Pages 0.3.0、API 2、7 routes、72 assets、manifest/actual identical、退役活动名称 0。
- 本恢复计划仅用新任务 R38—R41 冻结当前有效 release，重新冻结页面事实，最多一次删除精确旧 Token，完成生产烟测和证据收口。
- 成功终态：账户 Token `uxuvideo` 消失；`feichulai`、当前最小权限用户 Token、构建 Token、全局密钥、Worker secrets、D1、部署与日志配置均不变；生产认证、匿名、版本和安全合同全绿；R38—R41 evidence/receipt/todo 一致。
- 不修改产品源码、版本、依赖、D1 数据、Worker Secret/变量、部署、Pages 远端、其他 Token、Git 提交或远端分支。

## 2. 任务图与不可变规则

```text
S22-R38 当前 release 与页面身份重冻结
   -> S22-R39 动作时确认与一次删除
      -> S22-R40 删除后生产烟测
         -> S22-R41 脱敏证据与 ship 收口
```

| 波次 | 任务 | 阻塞后续 | 共享资源 | 开始门槛 |
|---:|---|---|---|---|
| 0 | R38 | R39—R41 | 当前 Pages release、Token 表、Section 22 evidence | 当前计划批准 |
| 1 | R39 | R40—R41 | Cloudflare Token 表与稽核 | R38 GREEN + 动作时确认 |
| 2 | R40 | R41 | 生产 Worker、D1 只读状态、认证会话 | R39 GREEN |
| 3 | R41 | 无 | evidence、receipt、todo | R38—R40 GREEN |

1. `work-products/plan.md` 获批后不可变；批准快照位于 `work-products/debug/approval-baselines/s22-cloudflare-token-retirement-protected-release-recovery-20260823-06/plan.md`，两者原始字节必须一致。
2. todo 不进入 baseline 资源集，只由主代理原子更新；仅 completed 使用 `[x]`。
3. 每项任务使用全新 request、attempt、owner 与 `no_replace: true`；request/attempt 成功或失败均永久 consumed。
4. create 前依次执行规范 Git inventory 扫描与 target fingerprint；create 后依次执行 prewrite、inputs，任务结束执行 terminal。
5. Worker repository exclusion 必须精确包含当前 attempt root、当前 evidence/receipt、`work-products/tests/work/s22/UXUV-Pages` 与 `work-products/tests/work/s22/UXUVideo`；禁止宽泛排除 `work-products`。
6. Pages repository inventory 可排除 `.next`、`out`、`release`、`tsconfig.tsbuildinfo` 与既有测试生成目录；`release/current` 必须另列为 protected input。
7. R38 baseline 创建后，R38—R41 禁止运行 `npm run build`、`npm run release:build` 或其他会重建 `release/current` 的命令。已完成的本地门禁只作为 baseline 前证据；终态只运行不写 release 的检查。
8. 任一输入、保护输入、inventory、页面事实、owner、登录状态或资源类型漂移立即 blocked；不清理、不覆盖、不重试同一 attempt。
9. 浏览器证据只保存脱敏事实；不得保存 Token 值、Bearer、Cookie、认证头、邮箱、账户内部标识、IP 或原始审计 JSON。
10. 使用现有 Node v20.19.2 与仓库本地工具链；不安装依赖、不使用 npx、不创建仓库外环境。

## 3. 通用 baseline 请求合同

每个请求都使用 `s22-execution-baseline-request/v2`，仓库映射固定为 Worker `.` 与 Pages `../UXUV-Pages`。通用 protected inputs：

- `worker:_worker.js`
- `pages:package.json`
- `pages:release/current`

通用验证顺序：

1. 对排除后的 `git ls-files --cached --others --exclude-standard` 做规范路径、大小写别名和常规文件类型扫描。
2. `node work-products/scripts/execution-baseline.mjs fingerprint --request <request> --set targets`
3. `node work-products/scripts/execution-baseline.mjs create --request <request>`
4. `node work-products/scripts/execution-baseline.mjs verify --manifest <manifest> --phase prewrite`
5. 读取冻结输入前执行 `verify --phase inputs`。
6. 写入合法 target/orchestration output 后执行 `verify --phase terminal`。

## 4. 任务合同

### S22-R38 — 当前 release 与页面身份重冻结

- 目标：把已验证的当前 Pages release、唯一删除对象与全部保护项绑定到新 attempt。
- 依赖：本计划批准；R34 completed；R35 blocked evidence/receipt/todo 快照只读。
- request：`work-products/debug/execution-baselines/S22-R38/request-run-20260823-s22-r38-01.json`。
- attempt：`run-20260823-s22-r38-01`；owner `main-agent:s22_r38`；root `work-products/debug/execution-baselines/S22-R38/run-20260823-s22-r38-01`。
- 读取：SPEC、本计划/批准快照、R34 evidence/receipt、R35 evidence/receipt/blocked todo、当前 Pages release；Cloudflare 账户/用户 Token 表、Worker `my-blog` 配置键名与生产状态。
- target：`work-products/evidence/section22/token-retirement-release-refreeze-20260823.md`。
- orchestration output：`work-products/evidence/section22/receipts/S22-R38.json`。
- 验收：当前 release 终审全绿；`uxuvideo` 唯一、启用、190 权限、最近使用 `—`；保护集合逐项可辨；生产用量 UI 正常；零外部写入。
- 失败/回滚：任何漂移或浏览器阻断即 blocked；不进入删除。

### S22-R39 — 动作时确认并一次删除账户级 `uxuvideo`

- 目标：按 action_id 最多一次永久删除 R38 冻结的唯一旧 Token。
- 依赖：R38 completed；页面事实冻结不超过 10 分钟；最终按钮前取得动作时确认。
- request：`work-products/debug/execution-baselines/S22-R39/request-run-20260823-s22-r39-01.json`。
- attempt：`run-20260823-s22-r39-01`；owner `main-agent:s22_r39`；root `work-products/debug/execution-baselines/S22-R39/run-20260823-s22-r39-01`。
- 输入：SPEC、本计划/批准快照、R38 evidence/receipt。
- target：`work-products/evidence/section22/token-retirement-delete-recovery-20260823.md`。
- orchestration output：`work-products/evidence/section22/receipts/S22-R39.json`。
- 验收：确认文本包含 action_id、目标名、190 权限、未使用、保护集合与不可逆/零重试；只提交一次；目标消失、保护集合不变、账户稽核记录成功。
- 失败/回滚：提交前零变化；结果未知时只读复核，绝不再次点击；删除后不重建过宽 Token。

### S22-R40 — 删除后生产认证与匿名烟测

- 目标：证明生产继续使用当前最小权限 Secret，功能与安全边界未受删除影响。
- 依赖：R39 completed；目标消失且稽核成功。
- request：`work-products/debug/execution-baselines/S22-R40/request-run-20260823-s22-r40-01.json`。
- attempt：`run-20260823-s22-r40-01`；owner `main-agent:s22_r40`；root `work-products/debug/execution-baselines/S22-R40/run-20260823-s22-r40-01`。
- 输入：SPEC、本计划/批准快照、R39 evidence/receipt。
- target：`work-products/evidence/section22/token-retirement-post-delete-smoke-recovery-20260823.md`。
- orchestration output：`work-products/evidence/section22/receipts/S22-R40.json`。
- 验收：生产根页面 200 与安全头；`/api/config` 为 Worker 2.0.0、Pages 0.3.0、API 2；已认证 super_admin 用量 UI 返回四项当前数据；匿名管理用量请求 fail-closed；未知 API 为结构化 404；Dashboard 当前 deployment、D1 binding、Secret 键名与 logs-off 状态不变。
- 失败/回滚：任一生产检查异常即 NO-GO；不改配置、不部署、不写 D1。

### S22-R41 — 脱敏证据、账本与 ship 收口

- 目标：审计 R38—R40 的证据、receipt、todo 与上线判定，输出最终 GO/NO-GO。
- 依赖：R38—R40 completed。
- request：`work-products/debug/execution-baselines/S22-R41/request-run-20260823-s22-r41-01.json`。
- attempt：`run-20260823-s22-r41-01`；owner `main-agent:s22_r41`；root `work-products/debug/execution-baselines/S22-R41/run-20260823-s22-r41-01`。
- 输入：SPEC、本计划/批准快照、R38—R40 evidence/receipt、既有本地 release evidence。
- target：`work-products/evidence/section22/token-retirement-final-recovery-20260823.md`。
- orchestration output：`work-products/evidence/section22/receipts/S22-R41.json`。
- 验收：新 evidence/receipt JSON 可解析且无敏感值；plan 与批准快照一致；todo 状态/复选框一致；保护输入与 repo inventory terminal GREEN；产品源码与 Pages tracked tree无新差异；@review 无未解 Critical/Important；@ship 明确 GO 或 NO-GO、回滚边界与证据层级。
- 失败/回滚：证据或 terminal 失败即 R41 blocked/NO-GO，只修新恢复 evidence/todo，不改历史 attempt。

## 5. 批准与发布边界

- 用户在 2026-08-23 明确批准计划与连续执行，并授权 Cloudflare/D1/Pages 发布操作；本计划保持同一 action_id、目标、保护集合和零成本边界，可在合同全绿后连续执行。
- 用户已对该 action_id 给出一次明确确认，但 R35 因保护输入漂移未执行；R39 必须在重新冻结后的最终删除按钮前满足动作时确认，不将 R35 确认伪记为已执行。
- 当前任务不需要新的 Worker/Pages 部署；若生产证据显示必须部署、改 Secret/变量、写 D1、commit 或 push，立即 NO-GO 并另立规格/计划。
