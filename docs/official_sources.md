# Lyria 官方参考资料索引

核查日期：2026-12-18。检索范围：Google Cloud Documentation · Gemini Enterprise Agent Platform · Gemini API music generation。

本项目不是 Google 官方产品。“全部”指覆盖本 Demo 用到的主干文档，不宣称穷尽历史版本、论坛帖或未来页面。

Lyria 用于**生成和编辑音乐**。Cloud 的 Lyria 3 支持文字与图片，Lyria 2 生成器乐；本 Demo 的 Lyria 4 工作台使用 Developer API，支持纯器乐参考和多轮编辑，不接受图片或上传人声。首页提供四模型选型，以下按平台整理官方依据。

## 先读这几个

| 官方链接 | 能解决的问题 | 对应项目位置 |
| --- | --- | --- |
| [Lyria 概览](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/overview) | 3 Clip 30 秒；3 Pro 最多约 184 秒带结构与人声；SynthID | 入门页；catalog.py |
| [用 Lyria 生成音乐](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/generate-music) | Interactions（global）vs lyria-002 predict；图的 uri / data | 短片 / 成曲 / 配乐；lyria.py |
| [Lyria 3 模型卡](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/lyria/lyria-3) | 30 秒 / 184 秒、44.1 kHz MP3、8 种歌声语言、Lyria 3 无 negative_prompt | 入门页「能撑多久」 |
| [提示词指南](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/music-gen-prompt-guide) | 体裁框架、歌词、时间戳、BPM、Intensity、最多约 10 张图或 PDF | 工作台可选项；样例 |
| [Lyria 2 API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/lyria-music-generation) | prompt / negative_prompt / seed / sample_count；约 32.8 秒 WAV | 配乐页 |
| [ADC 配置](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc) | 本地登录 | README 第 1 节 |

## 能力与边界

| 官方链接 | 用途 |
| --- | --- |
| [Interactions API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api) | Vertex 上 Lyria 3 的正式调用。不要用 generateContent |
| [Gemini API：Lyria 音乐生成](https://ai.google.dev/gemini-api/docs/music-generation) | API Key 路径已有 `lyria-4` / `lyria-3.5`；本 Demo 在 `/lyria4` 接入 Lyria 4，未接入 Lyria 3.5。RealTime 已于 2026-12-15 关闭，见官方生命周期表 |
| [启用 Vertex AI API](https://console.cloud.google.com/flows/enableapi?apiid=aiplatform.googleapis.com) | 403 / API 未启用 |

## 相关但不是本 Demo 的路径

这些页面容易和 Lyria 搜到一起。

| 官方链接 | 为什么不是本页 |
| --- | --- |
| [Cloud TTS](https://docs.cloud.google.com/text-to-speech/docs) | 念稿，不是作曲 |
| [Gemini Live](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/live-api) | 实时对话，不是出一首 MP3 |

本轮模型阶段、退役日期及平台边界见 [模型生命周期核查表](model-lifecycle.md)（2026-12-18）。

## Lyria 4 创作与编辑（2026-12-18 新增）

从首页模型卡或工作台菜单进入 **Lyria 4 创作与编辑**（`/lyria4`），或直接打开本机 `http://127.0.0.1:8004/lyria4`。原 Cloud 三个工作台继续使用 ADC；Lyria 4 独立使用 **Gemini Developer API v1beta / Interactions**，模型 `lyria-4` 为 GA，官方未公布下架日期。服务端设置付费层 `GEMINI_API_KEY`，Cloud Run 通过 Secret Manager 绑定，浏览器不接触密钥。

| 主要能力 | 演示操作 | 可观察结果 |
| --- | --- | --- |
| 文字成曲 | 默认爵士样例 → 预览 → 生成 | 约 45 秒至 5 分钟的 48 kHz 立体声，MP3 / WAV 可选，试听与手动下载 |
| 器乐风格参考 | 选择风格参考 → 上传纯器乐 → 确认 → 描述新曲 | 参考音色与氛围，生成新编曲 |
| 直接编曲 | 切直接编曲 → 同一参考 → 描述配器 | 尽量保留原参考的时间结构 |
| 多轮/局部编辑 | 对已完成版本点「接着修改」→ 选编辑示例 | 用 previous_interaction_id 连接，保留旧版本，可分支 |
| 前接、续写、改词、声部 | 选对应示例，每轮一个声部操作 | 新版本音频与歌曲结构文本 |
| 停止等待与恢复 | 提交后停止等待 → 刷新 → 恢复查询 | 继续查询同一任务，不重复生成/计费 |

参考只接受纯器乐 WAV / MP3：不含语音、哼唱、人声；3–307 秒、1 段，Demo 限制文件 20 MB。生成的带人声歌曲应通过历史版本继续编辑，不能重新上传。Lyria 4 不支持图像，不沿用旧 Cloud 工作台的图片参数。

任务使用 background=true、store=true。上游偶尔先返回 completed 再出现音频步骤，Demo 会继续查询同一任务，直到收到真实音频。查询连续等待上限 20 分钟，之后可手动恢复。浏览器保存最近 12 个版本的任务凭证，凭证绑定 HttpOnly 浏览器 Cookie、24 小时有效；不构建长期作品库。Cloud Run 内仅缓存最多 4 个、合计约 96 MB 的音频文件，缓存丢失会重新获取已有 Interaction，不会重新生成。官方付费层 Interaction 保留期为 55 天；请及时下载作品。

预览不计费，每次生成/编辑计费；停止等待、放弃追踪不等于取消云端任务。密钥权限、配额或内容失败均显示错误；不会自动重试创建付费任务。


官方依据：位于 `/lyria4#guide`：[模型规格](https://aistudio.google.com/docs/models/lyria-4)、[生成/参考/编辑指南](https://aistudio.google.com/docs/music-generation)、[Interactions 数据保留](https://aistudio.google.com/docs/interactions-overview#data-storage-retention)。实际请求固定 `Api-Revision: 2026-05-20`；REST MP3 请求使用 `audio/mp3`，响应可返回 `audio/mpeg`，从 `steps[].content[]` 读取音频。