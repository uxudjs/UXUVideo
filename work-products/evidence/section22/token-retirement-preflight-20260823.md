# S22-R34 旧账户 Token 退役预检

## 结论

`GREEN / READ-ONLY PREFLIGHT`。本次只读取 Cloudflare Dashboard 与 UXUVideo 生产 UI；未打开删除对话框，未修改 Token、Worker、Secret、变量、D1、部署、日志或其他远端状态。

## 删除对象

- 账户级 Token 表共 2 行，`uxuvideo` 唯一。
- 状态：启用。
- 权限：页面明确显示“全部 190 个权限”，摘要为 `Realtime Read, Messaging Read +188`。
- 最近使用：`—`。
- 创建与最后修改：均显示 2 天前。

## 保护对象

- 账户级 `feichulai`：`Account Analytics Read`，启用，最近使用显示 1 天前。
- 用户级 `UXUVideo Analytics Read 2026-08-22`：`Account.Account Analytics`，仅 1 个账户，启用。
- 用户级 `my-blog build token` 及页面所列其他构建 Token：均保持启用；未打开编辑、删除或重新生成动作。
- Global API Key、Origin CA Key、其他账户/用户 Token：未执行任何动作。

## Worker 与生产用量

- 生产 Worker：`my-blog`；自定义域名为项目现有生产域名，当前部署显示约 19 小时前的手动部署。
- 绑定：D1 `DB` 仍连接 `my-blog`。
- 变量/Secret 仅核对键名：`ADMIN_PASSWORD`、`AUTH_SECRET`、`CF_ACCOUNT_ID`、`CF_ANALYTICS_API_TOKEN`；未读取或保存任何值。
- `CF_ANALYTICS_API_TOKEN` 仍为加密 Secret；部署历史显示该键已在当前候选发布前完成更新。
- Workers Logs 与 Workers Traces 均为停用；未改变开关。
- 已登录生产 UI 的“Cloudflare 用量”区域同源加载成功：Workers 账户请求 26 / 100,000、账户错误 0、D1 读取 0 / 5,000,000、D1 写入 0 / 100,000、D1 存储 0 MB / 5,000 MB，观测时间为 2026-08-23 09:52:23 UTC。
- 直接顶层导航用量 API 被同源门以 `ORIGIN_MISMATCH` 拒绝；这是预期安全行为，生产 UI 的同源请求仍正常。

## 失效与动作边界

- R35 开始时必须重新读取账户 Token 行并在同一登录会话内重新冻结；本文件不替代删除前 10 分钟门。
- 名称、唯一性、190 权限、启用状态、未使用状态、保护集合、最小权限 Token 或生产用量任一漂移，立即停止。
- 删除按钮最终提交前仍需用户动作时确认；本预检没有删除授权效果。

## 脱敏检查

本文件不含 Token 值、Bearer、账户内部资源标识、审计 IP、Cookie、认证头、用户邮箱或原始审计 JSON。
