# 第十一恢复计划：旧账户 Token 退役与生产复验

> 候选 ID：`s22-cloudflare-token-retirement-20260823-01`
> 状态：AWAITING_PLAN_APPROVAL
> 执行策略：`serial`
> fast 请求：否
> 安全并发上限：1
> 串行原因：四项任务连续读写同一 Cloudflare 账户、Token 清单、Worker 生产环境与本地证据命名空间；删除不可逆，任何并行都可能使身份核对、确认和烟测证据失去先后因果。

## 1. 规划依据与充分性

- 用户的明确目标是：创建并使用仅含目标账户 `Account Analytics: Read` 的新 Token，将其配置为 Worker Secret，撤销旧 Token，并完成精确 Worker 候选的生产烟测。
- 已完成且无需重复的部分：新用户 Token `UXUVideo Analytics Read 2026-08-22` 已启用并限定为一个账户的 Account Analytics 权限；`CF_ANALYTICS_API_TOKEN` 已作为加密 Secret 配置；旧值已轮换失效；第一枚临时 Token 已删除；精确 Worker 候选已部署；认证与匿名生产烟测通过。
- 2026-08-22 的 Cloudflare 只读审计建立了剩余旧 Token 的唯一身份：账户级 Token `uxuvideo`，两天前创建，包含 190 项权限，最近使用时间为 `—`，状态为启用。它与用户级 `my-blog build token`、`feichulai` 账户 Token 及当前最小权限 Token 均可区分。
- 当前目标、唯一删除对象、保护对象、验证条件和不可逆回滚边界均已明确；本轮是凭据卫生与生产复验，不改变产品接口、数据、架构或兼容性，因此不需要新增产品规格。
- 本计划不保存或请求任何 Token 值、内部资源标识、审计 IP、Cookie 或认证凭据；人类可见身份只使用 Token 名称、权限摘要、日期和状态。

## 2. 成功标准

1. 删除前重新确认账户级 `uxuvideo` 仍是唯一同名启用 Token，仍为 190 项权限且无使用记录；任一事实漂移即停止。
2. 删除前重新确认用户级 `UXUVideo Analytics Read 2026-08-22` 仍为一个账户的 Account Analytics 权限、状态启用，并已被生产用量接口使用。
3. 只有账户级 `uxuvideo` 被删除；`feichulai`、`my-blog build token`、其他构建 Token、Global API Key、Origin CA Key 与当前最小权限 Token 均不改变。
4. 删除操作在最终点击前取得浏览器动作时确认；计划批准与 `@uxu-code:build` 均不能替代该确认。
5. 删除后账户 Token 清单不再出现 `uxuvideo`，Cloudflare 稽核记录出现对应成功删除事件，且不保留原始审计 JSON 中的敏感字段。
6. 当前生产 Worker 不重新部署也能继续由最小权限 Secret 返回正常账户用量；匿名、错误路由、安全响应头与版本合同仍正常。
7. 本轮不修改 `_worker.js`、Pages、D1、Worker 变量/Secret、版本、依赖或生产日志开关，不 commit、不 push、不重新部署。

## 3. 依赖图与波次

```text
S22-R26 只读身份冻结
   -> S22-R27 动作时确认并删除旧账户 Token
      -> S22-R28 删除后生产烟测
         -> S22-R29 脱敏证据与账本收口
```

| 波次 | ready 任务 | frozen 任务 | 屏障 | 解锁条件 |
|---:|---|---|---|---|
| 0 | S22-R26 | S22-R27—R29 | Token 身份与保护清单 | R26 全部验收通过且无漂移 |
| 1 | S22-R27 | S22-R28—R29 | 不可逆删除与动作时确认 | 用户在最终删除前明确确认，随后删除成功且清单复核通过 |
| 2 | S22-R28 | S22-R29 | 生产功能与安全合同 | 认证、匿名、版本与响应头烟测全部通过 |
| 3 | S22-R29 | 无 | 证据脱敏和账本一致性 | 证据检查、diff check 与 todo 原子终态通过 |

## 4. 任务

### S22-R26 — 旧 Token 身份与保护清单冻结

- 目标：在任何外部写入前，以 Cloudflare 当前页面重新证明删除对象与所有保护对象。
- 依赖：本计划已获普通批准，并由后续显式 `@uxu-code:build` 启动；既有生产候选仍在线。
- 读取范围：Cloudflare 账户 API Token 清单、用户 API Token 清单、稽核记录、`my-blog` Worker 的 Secret 名称与当前生产状态、既有 Section 22 生产证据。
- 写入范围：仅 `work-products/evidence/section22/token-retirement-preflight-20260823.md`；允许创建该标准默认输出，不修改历史 evidence、receipt 或 baseline。
- 生成输出：一份不含 Token 值、内部资源标识、IP、Cookie 或原始审计 JSON 的预检记录。
- 共享可变资源：Cloudflare Token 清单、Worker 生产状态、`work-products/evidence/section22/`。
- 验收：
  - 账户级 `uxuvideo` 唯一、启用、190 项权限、最近使用为 `—`；
  - 当前最小权限用户 Token 唯一、启用、仅一个账户的 Account Analytics 权限；
  - 保护对象清单逐项记录，任何名称重复、状态/权限漂移或无法访问即 `blocked`，零外部写入。
- 聚焦验证：浏览器只读核对两类 Token 表、审计事件和 Worker Secret 名称；无 shell 命令；不得并行。
- 失败保留与回滚：保留脱敏预检失败原因；没有外部修改，无需回滚；不得凭名称猜测继续。
- 波次与开始条件：波次 0；计划批准和显式 build 后立即 ready。
- 主代理集成责任：主代理独立复核页面事实，写入脱敏证据，并原子更新 todo 的 R26 状态。

### S22-R27 — 动作时确认并删除账户级 `uxuvideo`

- 目标：仅撤销已冻结的过宽且未使用账户 Token。
- 依赖：S22-R26 `completed`；当前页面仍显示完全相同的目标行；最终删除按钮前取得用户动作时确认。
- 读取范围：R26 预检记录、账户 Token 表中的 `uxuvideo` 行、删除确认对话框与删除后稽核记录。
- 写入范围：
  - Cloudflare 账户 Token 清单：仅删除名称为 `uxuvideo` 且与 R26 权限/状态/时间特征一致的目标；
  - `work-products/evidence/section22/token-retirement-delete-20260823.md`。
- 生成输出：Cloudflare 成功删除状态与脱敏的删除后清单/稽核摘要。
- 共享可变资源：Cloudflare 账户 Token 清单、稽核记录、Section 22 evidence 命名空间。
- 验收：
  - 操作菜单选择 `删除`，不选择编辑或重新产生；
  - 最终删除前立即向用户确认精确对象、影响和不可逆性；
  - 删除后 `uxuvideo` 消失，`feichulai` 及所有用户 Token 未改变；
  - 稽核记录显示对应删除成功。
- 聚焦验证：删除后重新加载账户 Token 页面并读取稽核记录；无 shell 命令；不得并行。
- 失败保留与回滚：删除前失败时保持目标不变；删除不可逆，不自动重建 190 权限 Token。若误删风险无法排除，必须停止；若删除后生产异常，进入 R28 诊断但不得恢复过宽 Token。
- 波次与开始条件：波次 1；仅在 R26 全绿且动作时确认后 ready。
- 主代理集成责任：主代理执行唯一一次精确删除、复核保护对象并记录脱敏结果；不得把计划批准解释为删除确认。

### S22-R28 — 删除后生产认证与匿名烟测

- 目标：证明生产 Worker 仅依赖当前最小权限 Secret，旧账户 Token 删除未影响功能或安全边界。
- 依赖：S22-R27 `completed`，目标 Token 已从清单消失。
- 读取范围：当前 `my-blog` 生产 Worker、既有登录会话、`/`、`/api/config`、`/api/admin/usage`、未知 API 路由、Cloudflare Worker 当前部署状态与日志开关状态。
- 写入范围：仅 `work-products/evidence/section22/token-retirement-production-smoke-20260823.md`；不得更改 Worker、Secret、变量、D1、部署或日志开关。
- 生成输出：认证与匿名生产烟测的脱敏摘要。
- 共享可变资源：生产 Worker、现有登录会话、Section 22 evidence 命名空间。
- 验收：
  - 已认证 `super_admin` 请求 `/api/admin/usage` 返回 HTTP 200、`configured: true`、`source: cloudflare-graphql`、合法 `observedAt` 与非负 Workers/D1 账户指标；
  - 未认证 `/api/admin/usage` 返回 401 `AUTH_REQUIRED`；未知 API 返回 404 `API_ROUTE_NOT_FOUND`；
  - 根路径返回 200，HSTS、CSP 与 `nosniff` 存在；`/api/config` 仍报告 Worker 2.0.0、Pages 0.3.0、API Contract 2；
  - Dashboard 仍将当前精确候选标记为最新/使用中，Workers Logs 保持关闭；不重新部署。
- 聚焦验证：在已登录浏览器中执行认证和匿名请求并核对可见响应；无 shell 命令；不得并行。
- 失败保留与回滚：保留脱敏失败阶段与响应码；不重建过宽 Token、不轮换当前 Token、不改 Secret。若认证会话失效，交由用户重新登录；若最小 Token/Secret 异常，停止并另行诊断。
- 波次与开始条件：波次 2；R27 删除与稽核复核成功后 ready。
- 主代理集成责任：主代理区分生产、Dashboard、匿名和认证证据，禁止用本地测试替代生产结论。

### S22-R29 — 脱敏证据与执行账本收口

- 目标：只在全部外部与生产验收通过后形成可审计终态。
- 依赖：S22-R26—R28 均 `completed`。
- 读取范围：三份本轮证据、Cloudflare 最终 Token 清单与稽核摘要、当前 `work-products/todo.md`。
- 写入范围：三份本轮 evidence 的必要脱敏修订、`work-products/evidence/section22/token-retirement-final-20260823.md` 与 `work-products/todo.md`；不修改 `work-products/plan.md` 批准字节。
- 生成输出：最终脱敏报告与 todo 原子终态。
- 共享可变资源：Section 22 evidence 命名空间与 todo。
- 验收：
  - 最终报告明确列出已删除对象、保护对象、生产烟测与不可逆回滚边界；
  - 不含 Token 值、Bearer 字符串、内部资源标识、审计 IP、Cookie、认证头或原始审计 JSON；
  - todo 的显式状态与复选框原子一致；仅 `completed` 对应 `[x]`；
  - `git diff --check -- work-products/plan.md work-products/todo.md work-products/evidence/section22` 通过。
- 聚焦验证：`git diff --check -- work-products/plan.md work-products/todo.md work-products/evidence/section22`；不得并行。
- 失败保留与回滚：证据检查失败则 R29 保持 `blocked`，保留已发生的真实删除与烟测事实，不伪造 completed；修复仅限本轮证据和 todo。
- 波次与开始条件：波次 3；R28 全绿后 ready。
- 主代理集成责任：主代理执行最终脱敏、状态一致性和差异检查，不 commit、不 push、不部署。

## 5. 失败与回滚总则

- 任一预检事实漂移、目标名称重复、权限摘要不一致、页面无法可靠定位、出现 CAPTCHA/MFA 或用户未在最终删除前确认时，立即停止且不删除。
- 删除账户 Token 是不可逆外部变更；回滚不是重建 190 权限 Token。生产应继续使用当前最小权限用户 Token；若失败，保留删除事实并另行诊断 Secret/权限。
- 生产烟测不得启用临时日志；若页面状态意外显示日志已开启，先停止并请求独立授权，不以关闭未知外部状态掩盖漂移。
- 保留所有既有未跟踪 execution baseline 与测试 work 目录；本计划不清理、不移动、不纳入候选。

## 6. 授权边界

- 本消息仅创建待批准计划，不执行 `@uxu-code:build`、网络写入、Token 删除、Secret 修改、commit、push 或部署。
- 普通计划批准只允许后续显式进入 `@uxu-code:build`；Cloudflare 删除仍需在最终按钮前取得动作时确认。
- 本轮不修改业务代码、测试代码、版本、D1、Worker 配置或 Pages。
