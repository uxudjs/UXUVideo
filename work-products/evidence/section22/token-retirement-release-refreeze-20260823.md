# S22-R38 当前 release 与旧 Token 身份重冻结证据

## 结论

- 状态：`GREEN`。
- Cloudflare 访问：只读。
- 外部写入：`0`。
- 删除提交：`0`。
- 当前 Pages release、唯一删除对象、保护集合和生产状态已绑定到 `run-20260823-s22-r38-01`。

## 本地 release 身份

- Worker：`2.0.0`。
- Pages：`0.3.0`。
- API contract：`2`。
- Worker compatibility：`>=2.0.0 <3.0.0`。
- 静态 routes：7。
- release assets：72。
- manifest 与实际 release：`IDENTICAL`。
- 活动退役名称：0。
- R38 task temp：empty。
- R38 baseline 创建后未再运行 build 或 release rebuild 命令。

## 账户级 Token 清单

- 列表总数：2。
- 删除目标 `uxuvideo`：唯一一行、启用、190 项权限、最近使用时间为 `—`。
- 保护对象 `feichulai`：唯一一行、启用、`Account Analytics Read`，保持不变。
- 页面没有打开删除确认框，本任务未执行任何删除动作。

## 用户级 Token 保护集合

- `UXUVideo Analytics Read 2026-08-22`：唯一、启用、`Account.Account Analytics`、范围为 1 个账户。
- `my-blog build token` 与其他既有 build Token 均保持可辨且启用。
- Global API Key 与 Origin CA Key 不在本任务操作范围内，未打开、未修改。

## 生产 Worker 与用量

- Worker：`my-blog`，自定义生产域可访问且认证会话有效。
- 配置键名保持存在：`ADMIN_PASSWORD`、`AUTH_SECRET`、`CF_ACCOUNT_ID`、`CF_ANALYTICS_API_TOKEN`；秘密值未读取。
- D1 binding：`DB` 指向 `my-blog`。
- Workers Logs 与 Workers Traces 开关保持关闭。
- 生产设置页用量状态为正常：Workers 请求 55/100000、账户错误 0；D1 读取 53/5000000、写入 1/100000、存储 0MB/5000MB。
- 用量观测时间：2026-08-23 10:38:32 UTC；Analytics 可能延迟，仅用于只读健康核对。

## 保护边界

- 未写 D1、Worker 变量/Secret、deployment、Pages 远端、日志配置、其他 Token 或 Git 历史。
- 后续 R39 必须复验本证据与 baseline，重新读取目标行，并在最终按钮前满足动作时确认；只允许一次删除提交。
