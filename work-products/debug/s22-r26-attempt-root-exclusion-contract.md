# S22-R26 attempt-root 排除合同失败

## 复现

- 命令：`node work-products/scripts/execution-baseline.mjs create --request work-products/debug/execution-baselines/S22-R26/request-run-20260823-s22-r26-01.json`
- 结果：失败，错误为 `worker repository exclusion must explicitly include the attempt root`。
- 失败层级：request schema/仓库排除合同校验；baseline root、manifest、evidence、receipt 和浏览器任务均未创建或启动。

## 根因

R26 request 只排除了任务父目录 `work-products/debug/execution-baselines/S22-R26`，没有同时列出精确 attempt root `work-products/debug/execution-baselines/S22-R26/run-20260823-s22-r26-01`。v2 工具要求精确 attempt root 排除项，禁止用祖先目录替代该身份。

## 处置

- 保留原 request，不覆盖、不修改、不重用 attempt ID。
- 将 R26 标记为 `blocked/not-launched`，外部写入为 0，Cloudflare 访问为 0。
- 后续通过新的计划候选和新任务/attempt ID 修复；每个 request 同时列出任务根与精确 attempt root，并在执行前先用 `fingerprint`/schema 路径校验确认合同。

## 未改变范围

未修改产品代码、测试代码、Pages、D1、Worker 配置、Token、部署、Git 历史或远端状态。
