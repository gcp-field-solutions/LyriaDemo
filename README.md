# 配乐实验室 · Lyria

模型 GA/Preview 状态、官方下架日期与迁移建议：[生命周期核查表](docs/model-lifecycle.md)。运行中的 Demo 顶栏可打开“模型状态与下架”(`/models`)。核查日期：2026-12-18。

音乐 API 教学 Demo：在浏览器体验 **Cloud 上的 Lyria 3 / 2** 与 **Gemini Developer API 上的 Lyria 4**。Python FastAPI，没有 Node 前端。

这不是 Google 官方产品。资料核查日期：**2026-12-18**。

它也不是 Cloud TTS，不是 Gemini Live。Lyria 是作曲，不是念稿，也不是实时对话。

## 首页与演示路线

首页先展示能力总览、四个模型的任务卡片及关键边界。每张卡直接给出适用场景、时长、输入输出与 GA / Preview 状态；「展开逐项对比」补充平台、鉴权与模型 ID。能力信息复核日期：2026-12-22。

建议先用首页解释「文字生成音乐 → 按任务选模型 → 了解输入和编辑边界」，再进入工作台。首次演示可选 Lyria 4 的默认爵士器乐，先免费预览请求，再按需付费生成。

- 首页 `/`；模型选择 `/#models`；能力边界 `/#boundaries`。
- Lyria 4 `/lyria4`：新作、器乐参考、编曲及多轮编辑。
- Cloud 工作台 `/#clip`、`/#song`、`/#score`：核心描述和生成试听优先，歌词、图片、种子及 API 配置按需展开。
- 入门与接入指南 `/#learn`、官方资料 `/#sources`；模型状态 `/models`。

首页比较的是本 Demo 已接入的四个工作台，非全部 Lyria 型号。Lyria 4 支持器乐参考与编辑，不支持图片；图片作曲仍选 Lyria 3。Cloud 三页与 Lyria 4 的鉴权分别配置。

## 当前测试与历史作品

Lyria 4 默认进入独立的当前测试；旧作品留在消息盒子，主动点「查看结果」或「返回任务」才载入对应测试。点击「＋ 新建测试」会清空当前表单、状态和结果视图，历史任务及作品仍保留。新测试不会取消另一个测试正在运行的云端任务。

当前测试及文字草稿在本标签页内跨页面与刷新保留，参考音频需重新选择。模型工作台在当前标签页切换；外部官方文档仍单独打开。Cloud 流式请求未结束时会提示先完成或停止等待，避免切走后丢失连接。

## 生成状态与消息盒子

首页、工作台和模型状态页的顶栏均提供「消息」。点击生成后立即显示任务阶段与已等待时间；Lyria 4 区分提交、排队 / 作曲、等待最终音频、完成、失败与状态待确认。完成或失败会保留未读提醒，可从消息直接返回任务或结果。

Lyria 4 的同一任务会在切页、刷新后继续查询；「停止等待」暂停本浏览器查询，「恢复查询」只读取同一个任务，不重新生成。断线与提交结果不明确时不会自动重发付费请求。失败任务没有误导性的恢复按钮。Cloud 三个工作台使用页面连接：可在同页切换到指南查看消息，但关闭或刷新后不能恢复该次流式生成，界面会明确显示连接中断。

任务入口在本浏览器保留 24 小时，最多保留 36 条近期记录（仍待处理的任务不淘汰），不是长期作品库。清除已完成消息只隐藏消息，保留可用版本；放弃追踪未完成任务不取消云端作曲或退款。请及时下载作品。浏览器禁用存储时会提示无法跨页保存。

状态回归：`node --test tests/task-store.test.cjs`；后端：`python -m pytest -q`。时序测试使用受控上游，覆盖重复点击、停止 / 恢复、晚返回、断线、刷新、旧数据迁移、过期及结果保留，不调用付费模型。

## 你能在页面上试什么

| 工作台 | 模型 | 区域 / 平台 | 做什么 |
| --- | --- | --- | --- |
| 创作与编辑 | `lyria-4`（GA） | Gemini Developer API | 约 45 秒至 5 分钟；纯器乐参考、多轮编辑、MP3 / WAV |
| 短片 | `lyria-3-clip-preview`（Preview） | `global` | 大约 30 秒 MP3；可人声、可器乐、可看图 |
| 成曲 | `lyria-3-pro-preview`（Preview） | `global` | 最多大约 184 秒；时间戳、歌词、结构写进提示词 |
| 配乐 | `lyria-002` | `us-central1` | 大约 32.8 秒 48 kHz WAV 器乐；`negative_prompt` / `seed` |

预览请求**不会**调用 Google。点「生成」或编辑才会请求对应平台，并可能产生费用。成曲常要等一至数分钟。

Lyria **不是万能接口**。它从文字及模型支持的参考素材生成音乐。Cloud 三页使用 ADC；Lyria 4 使用服务端 API Key，模型名和请求格式不要混用。

## 1. 准备 Cloud 项目

```bash
gcloud auth application-default login
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
gcloud services enable aiplatform.googleapis.com --project YOUR_PROJECT_ID
```

复制环境变量：

```bash
cp .env.example .env
# 填写 GOOGLE_CLOUD_PROJECT
# GOOGLE_CLOUD_LOCATION=global
```

不要把 `us-central1` 当成短片/成曲的区域。Lyria 3 只支持 **global**。配乐页 `lyria-002` 会**自动改成 us-central1**。

## 2. 安装并启动

需要 Python 3.11+。

```bash
cd LyriaDemo
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m uvicorn app:app --host 127.0.0.1 --port 8004
```

浏览器打开 http://127.0.0.1:8004

本机若已有 TTS（8001）、ASR（8002）、Live（8003），不要抢端口。Lyria 默认 **8004**。

## 3. 建议的点击顺序

1. **短片**页 → 样例「器乐吉他」→ 预览 → 生成 → 试听大约 30 秒
2. 同一页 → 样例「日语短片」：歌声语言写进提示词，官方表**没有普通话**
3. **成曲**页 → 样例「时间轴」：时长和卡点写在提示词里；更多说明可展开「引导歌曲结构与时间轴」
4. **配乐**页 → 样例「排除」→ 展开「排除元素与种子设置」查看 `negative_prompt`；样例「可复现」看 seed（不能和多条结果一起用）

## 4. 输入输出格式

| 方向 | 格式 |
| --- | --- |
| 浏览器 → Lyria 3 | 文本提示词；可选 JPEG/PNG |
| Lyria 3 → 浏览器 | MP3 44.1 kHz 192 kbps；可能附带歌词/结构文本 |
| 浏览器 → Lyria 2 | 美式英语 `prompt`；可选 `negative_prompt` / `seed` |
| Lyria 2 → 浏览器 | WAV 48 kHz，大约 32.8 秒器乐 |
| 连接 | 短片/成曲：Interactions；配乐：`lyria-002:predict` |

## 5. 命令行最小示例

```bash
.venv/bin/python examples/quickstart.py
```

这会发起一次真实的 Lyria 3 Clip 调用，可能计费。

## 6. 离线测试

```bash
.venv/bin/python -m pytest -q
```

测试不访问 Google。

## 7. 常见失败

| 现象 | 先查 |
| --- | --- |
| 预览可以、生成失败 | ADC、项目 ID、`aiplatform.googleapis.com`、账单 |
| 404 模型不存在 | 短片/成曲是否误用了 `us-central1`；配乐页是否误用了 `global` |
| 被安全过滤 | 版权歌词、模仿某歌手、不当内容。换提示词 |
| 429 | 官方大约每分钟 10 次 |
| 成曲很久 | 正常。Pro 常要一两分钟，最多约 184 秒 |
| 中文歌不像中文 | 官方歌声语言没有普通话 |

## 本 Demo 明确不做

Lyria RealTime（已于 2026-12-15 关闭）、PDF / GCS / File API 大文件、TTS、Live。看图：本页 JPEG/PNG 最多 10 张、内联合计约 100 MB。详见「入门指南」。

## 架构

浏览器只连你的本机后端。ADC 留在服务器，不会进前端。

```
浏览器  --HTTP-->  FastAPI (127.0.0.1:8004)  --HTTPS-->  Vertex Interactions / predict
```

2026-12-18 核查：Cloud 的 Clip/Pro 仍为 Preview、Lyria 2 为 GA。`lyria-002` 的 API 请求可显式指定 `location=global`，Demo 会使用全局主机；默认保留 us-central1。Developer API 的 Lyria 4 与已关闭的 RealTime 见生命周期表。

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

任务使用 background=true、store=true。上游偶尔先返回 completed 再出现音频步骤，Demo 会继续查询同一任务，直到收到真实音频。查询连续等待上限 20 分钟，之后可手动恢复。浏览器保存近期任务记录的凭证，凭证绑定 HttpOnly 浏览器 Cookie、24 小时有效；不构建长期作品库。Cloud Run 内仅缓存最多 4 个、合计约 96 MB 的音频文件，缓存丢失会重新获取已有 Interaction，不会重新生成。官方付费层 Interaction 保留期为 55 天；请及时下载作品。

预览不计费，每次生成/编辑计费；停止等待、放弃追踪不等于取消云端任务。密钥权限、配额或内容失败均显示错误；不会自动重试创建付费任务。

官方导览位于 `/lyria4#guide`：[模型规格](https://aistudio.google.com/docs/models/lyria-4)、[生成/参考/编辑指南](https://aistudio.google.com/docs/music-generation)、[Interactions 数据保留](https://aistudio.google.com/docs/interactions-overview#data-storage-retention)。实际请求固定 `Api-Revision: 2026-05-20`；REST MP3 请求使用 `audio/mp3`，响应可返回 `audio/mpeg`，从 `steps[].content[]` 读取音频。

测试：`python -m pytest -q`。部署继续沿用仓库 Cloud Run 方式；新增 `--update-secrets=GEMINI_API_KEY=YOUR_GEMINI_SECRET:VERSION`，运行身份只需对该 Secret 的读取权限。不要把密钥明文传进部署参数或写进镜像。
