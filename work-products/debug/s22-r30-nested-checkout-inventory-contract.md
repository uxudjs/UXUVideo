# S22-R30 嵌套 checkout inventory 合同失败

## 复现

- request 的 target fingerprint 已通过。
- baseline create 随后失败：`repository worker inventory path contains a noncanonical segment`。
- attempt root、manifest、浏览器访问、evidence 与外部写入均未发生。

## 根因

`git ls-files --cached --others --exclude-standard` 当前返回两个保留的历史测试 checkout 目录项：

- `work-products/tests/work/s22/UXUV-Pages/`
- `work-products/tests/work/s22/UXUVideo/`

它们以尾随 `/` 表示目录，不是 baseline 工具允许的规范常规文件路径。R30 request 未精确排除这两个历史目录，因此仓库 inventory 在快照创建前失败关闭。

## 处置

- 保留 R30 request，不修改、不重用；attempt 永久 consumed。
- 新计划使用新任务/attempt，并在 Worker repository exclusion 中精确列出两个无尾随斜杠的历史目录。
- baseline 前新增只读 inventory 规范化扫描，确认排除后不存在空、`.`、`..` 或尾随目录段，再运行 fingerprint/create。

## 未改变范围

未创建 baseline，未访问 Cloudflare，未修改产品、Pages、D1、Worker 配置、Token、部署、Git 历史或其他历史工件。
