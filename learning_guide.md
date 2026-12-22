# Lyria 学习与接入指南

核查日期：2026-12-18。这不是 Google 官方产品。

首次体验请先看首页四模型任务卡。本指南第 1–7 节聚焦 Cloud 的短片、成曲与器乐工作台；Lyria 4 的创作、参考和编辑见文末专节及 `/lyria4#guide`。

## 1. 能干什么 / 不能干什么

**Lyria = 作曲模型。** 你写一段描述（可选再给图），它吐出一段音乐。短片大约 30 秒；成曲最多大约 184 秒；配乐是另一代模型的大约 32.8 秒器乐 WAV。

**能干什么：** 短广告、循环垫乐、片头片尾、看着海报出配乐、指定歌词或时间轴、用 seed 冻住一条器乐。

**不能干什么：** 当 TTS 念稿、当 Live 语音助手、实时合奏（Lyria RealTime 已关闭）、克隆某位歌手、保证普通话流行歌、开一首无限长的电台。生成音频带 SynthID 水印。

---

## 2. Cloud 三页分别是谁

| 页 | 模型 | 区域 | 业务直觉 |
| --- | --- | --- | --- |
| 短片 | `lyria-3-clip-preview` | `global` | 先试 30 秒 |
| 成曲 | `lyria-3-pro-preview` | `global` | 要主歌副歌、要人唱 |
| 配乐 | `lyria-002` | `us-central1` | 只要器乐、要排除项、要同一条 |

短片和成曲是 **Interactions API**。配乐是 **predict**。JSON 不能互抄。

Vertex 上 Lyria 3 **不要** 走 `generateContent`。官方 CUJ 是 `client.interactions.create(...)`。

Gemini Developer API 已有 `lyria-4` / `lyria-3.5`。原有三页使用 Vertex + ADC，成曲模型 ID 是 `lyria-3-pro-preview`。新增 `/lyria4` 工作台独立使用 Developer API 付费层密钥。

---

## 3. 提示词怎么写

官方框架：

`[Genre] + [Mood] + [Instrumentation] + [Tempo] + [Vocal style & language] + [Lyrics]`

- 只要器乐：写 `instrumental`（本页有勾选，会自动拼进去）。
- 自备歌词：`Lyrics:` 或 `[Verse]` / `[Chorus]`。
- 成曲卡点：`[00:15]` 或 `[0:00 - 0:12]`，可写 BPM、Intensity、调性。
- 歌声语言（Lyria 3）：英语、德语、西班牙语、法语、印地语、日语、韩语、葡萄牙语。**没有普通话。**
- Lyria 2 的 prompt 官方要求 **美式英语**。

出处：[提示词指南](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/music-gen-prompt-guide)。

---

## 4. 能撑多久（按页看，对业务）

首页提供四模型选型对照；以下为 Cloud 三个工作台的使用限制。

**短片页：** 每条固定大约 **30 秒**。短广告、开屏、循环够用，不能当完整单曲。连点会撞大约每分钟 10 次的配额。

**成曲页：** 最多大约 **184 秒**。片头片尾够用，不是三分钟广播剧。时长写在提示词里，没有滑杆。生成常要等一两分钟。

**配乐页：** 大约 **32.8 秒** 器乐。seed 用来冻版本，不能和一次出几条一起用。

出处：[Lyria 3 模型卡](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/lyria/lyria-3)、[Lyria 2 API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/lyria-music-generation)。

---

## 5. 每个开关的业务价值

短片/成曲工作台的可选项下可展开 **开了会怎样 / 业务价值 / 不要用来**。多开一个不等于更好听。

Lyria 3 **没有** `negative_prompt`。要排除鼓或人声，去配乐页。

---

## 6. 本产品还有、网页 Demo 故意没接的能力

入门页那张表只列 **Lyria 自己有、但网页当场做不了** 的能力：

- **Lyria RealTime**：旧实时合奏 API 已于 2026-12-15 关闭，无自动转发。非实时新版 Lyria 4 参见生命周期页；Cloud ADC 工作台仍为 Lyria 3 / 2。
- **PDF / GCS 图 / File API**：官方 Interactions 支持；本页只收浏览器 JPEG/PNG 内联（最多 10 张，合计约 100 MB）。

下面这些 **不要** 写进那张表：TTS、Live、Chirp（别的产品）；模型不输出视频（Lyria 做不到，不是没接）。

---

## 7. 出问题看哪份文档

| 现象 | 打开 |
| --- | --- |
| 不知道 Lyria 是什么 | [Lyria 概览](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/overview) |
| 30 秒 / 184 秒 / 没有中文歌声 | [Lyria 3 模型卡](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/lyria/lyria-3) · 入门页「能撑多久」 |
| 提示词、时间戳、歌词 | [提示词指南](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/music-gen-prompt-guide) |
| Clip/Pro 怎么发请求 | [用 Lyria 生成音乐](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/music/generate-music) |
| seed / negative_prompt | [Lyria 2 API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/lyria-music-generation) |
| 登录失败 | [ADC](https://docs.cloud.google.com/docs/authentication/provide-credentials-adc) |

完整索引见 [docs/official_sources.md](docs/official_sources.md)。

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

官方导览位于 `/lyria4#guide`：[模型规格](https://aistudio.google.com/docs/models/lyria-4)、[生成/参考/编辑指南](https://aistudio.google.com/docs/music-generation)、[Interactions 数据保留](https://aistudio.google.com/docs/interactions-overview#data-storage-retention)。实际请求固定 `Api-Revision: 2026-05-20`；REST MP3 请求使用 `audio/mp3`，响应可返回 `audio/mpeg`，从 `steps[].content[]` 读取音频。

测试：`python -m pytest -q`。部署继续沿用仓库 Cloud Run 方式；新增 `--update-secrets=GEMINI_API_KEY=YOUR_GEMINI_SECRET:VERSION`，运行身份只需对该 Secret 的读取权限。不要把密钥明文传进部署参数或写进镜像。
