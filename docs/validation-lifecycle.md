# 模型生命周期更新验证（2026-12-18）

本轮范围：模型入口与官方生命周期更新；保留原有语种、鉴权方式与核心工作流。

- 官方状态和日期的数据源：`static/model-lifecycle.json`；日期语义由 `docs/model-lifecycle.schema.json` 限定。
- 离线回归命令：`python -m pytest -q`。
- 实际通过：14 项；无付费生成测试。
- 本轮新增检查包括模型入口覆盖、平台隔离、日期语义、静态页与资源路由。
- Lyria 另验证 global 主机与 us-central1 区域主机分别构建；已退役 RealTime 不再进入未接功能表。

Cloud Run revision、线上验收与真实 API 调用结果在部署完成后另行记录。离线通过不能证明账号配额、区域权限或云端生成成功。
