# Lyria 4 接入验收 · 2026-12-18

- 入口 `/lyria4`；Developer API v1beta Interactions；付费层密钥仅服务端读取。
- 自动检查：20 项 Python 测试通过，覆盖原有工作台、模式/参考校验、音频步骤解析、completed 先于音频的延迟、签名凭证的归属/有效期/篡改、任务查询、Range 下载、多轮 ID 与缺少密钥等。
- 真实调用：文字器乐成曲返回 MP3；纯器乐 MP3 风格参考返回 979382 字节音频；previous_interaction_id 续写并选择 WAV，返回 9334508 字节、双声道、48000 Hz、48.544 秒音频。
- 浏览器：真实创建任务 → 停止等待 → 刷新 → 恢复同一任务 → 版本 1 完成；音频 duration=45.216 秒、paused=false、无解码错误；接着修改正确选择历史版本。一次本机网络超时后按官方建议将通信超时调整至 300 秒，重测通过。
- MP3 请求 MIME 使用服务实际接受的 audio/mp3，响应 audio/mpeg；解析 steps 中的 model_output 音频，不将歌曲结构文本当作完成成果。
- 直接编曲、局部/声部编辑由同一 Interactions 输入契约提供，自动检查模式分支及参数；真实代表调用覆盖风格参考与多轮续写，不声称逐一实测所有自然语言编辑配方的音乐效果。
- 文件与历史为临时演示状态：浏览器保留最近 12 个版本入口，签名任务凭证绑定 HttpOnly Cookie、24 小时有效。临时音频缓存最多 4 项且合计约 96 MB；缓存丢失可查询已有云端任务。停止等待不取消云端任务，不自动重试收费创建。

官方依据：[音乐生成与编辑](https://aistudio.google.com/docs/music-generation)、[模型卡](https://aistudio.google.com/docs/models/lyria-4)。GA / 下架日期见 [生命周期表](model-lifecycle.md)。
