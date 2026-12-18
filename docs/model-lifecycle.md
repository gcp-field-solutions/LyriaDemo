# Model lifecycle / 模型生命周期 / モデルのライフサイクル

核查 / Checked: **2026-12-18**. [Demo 页面 / Open page](/models).

GA/Preview describes launch stage, independently of deprecation. “Not before” is a lower bound, not a promised shutdown date. “Unannounced” means no official date was found, never “will not retire”. Cloud and Developer API lifecycles differ. This is a dated documentation snapshot, not a live availability probe.

GA/Preview 与弃用状态分开记录；“不早于”并非确定关停日；“未公布”不等于永不下架。Cloud 与 Developer API 分开核对。此表是有日期的文档快照，不代表账号实测。

| Model | API | Stage | Status | Retirement | Replacement | Integrated | Notes / 官方依据 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `lyria-3-clip-preview` | Gemini platform · Interactions · ADC | Preview | active | Unannounced / 未公布 | — | Yes | Cloud 当前仍为 Preview，约 30 秒；支持文本/图像输入。未公布退役日期。 [Source 1](https://docs.cloud.google.com/gemini/platform/models/lyria/lyria-3) |
| `lyria-3-pro-preview` | Gemini platform · Interactions · ADC | Preview | active | Unannounced / 未公布 | — | Yes | Cloud 当前仍为 Preview，最长 184 秒；不把 Developer API 升级建议当作 Cloud 停服公告。 [Source 1](https://docs.cloud.google.com/gemini/platform/models/lyria/lyria-3) |
| `lyria-002` | Gemini platform · predict · ADC | GA | active | Unannounced / 未公布 | — | Yes | Cloud GA 器乐。模型卡列 global，predict 参考仍示例 us-central1；现有 Demo 沿用已支持的区域，增加 global 支持。 [Source 1](https://docs.cloud.google.com/gemini/platform/models/lyria/lyria-002) [Source 2](https://docs.cloud.google.com/gemini/platform/reference/models/lyria-music-generation) |
| `lyria-4` | Gemini Developer API · v1beta · API Key | GA | active | Unannounced / 未公布 | — | Yes | GA。/lyria4 已接入 Developer API：文字成曲、纯器乐参考、直接编曲、多轮编辑与声部指令，MP3/WAV；无图像输入。未公布下架日期。 [Source 1](https://aistudio.google.com/docs/models/lyria-4) [Source 2](https://ai.google.dev/gemini-api/docs/deprecations) [Source 3](https://aistudio.google.com/docs/music-generation) |
| `lyria-3.5` | Gemini Developer API · API Key | GA | reference | Unannounced / 未公布 | — | Reference only | 另一套 API；当前无已公布下架日。不能直接填到本 Demo 的 Cloud 模型入口。 [Source 1](https://ai.google.dev/gemini-api/docs/deprecations) |
| `lyria-realtime-exp` | Gemini Developer API · Live Music | Experimental | retired | 2026-12-15 | — | Reference only | Live Music / BidiGenerateMusic 已关闭且不自动转发；不再推荐为可用实时合奏能力。 [Source 1](https://ai.google.dev/gemini-api/docs/deprecations) |

## 本轮更新 / Updates

- Cloud Clip/Pro 仍为 Preview，Lyria 2 为 GA；官方未公布这些 Cloud 模型的退役日期。
- 移除把 Lyria RealTime 当作可用能力的旧说明：该 Developer API 已于 2026-12-15 关闭。
- 新增 /lyria4 创作与多轮编辑工作台，服务端独立配置 Gemini Developer API 密钥；Cloud ADC 工作台保留。

数据真源 / Source of truth: `static/model-lifecycle.json`; schema: `docs/model-lifecycle.schema.json`. Update JSON, this document and affected model labels together after checking official sources.
