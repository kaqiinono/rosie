---
name: split-word-audio
description: 拆分英语单词教学录音，每词一个 MP3，保留词头、英文释义和例句。为 Rosie 英语课程添加或替换单词读音时，匹配本课词库、上传并绑定整轨和逐词音频。也适用于仅本地切割和 add-english-lesson 联动。
metadata:
  version: "1.1.0"
  trigger: "/split-word-audio"
---

# 单词音频按词分割

按实际朗读切分，每个词或完整词组一个文件。教学录音中的词头、英文释义、例句放在一起，切点选在词头前约 1 秒的静音处。单纯读词的录音只保留实际读音。课文跟读、逐句听记见 [add-listening](../add-listening/SKILL.md)。

## 处理范围

- 用户只要求切割或导出时仅交付本地文件。为 Rosie 指定课次添加或替换单词录音，或由 [add-english-lesson](../add-english-lesson/SKILL.md) 接入配套录音时，默认完成切割、上传、绑定与回读。遵守用户对课次、替换范围和仅本地处理的限定。
- 按 `stage / unit / lesson` 从 [共享词库](../../../packages/english/SHARED-VOCABULARY.md) 的 `vocabulary_positions` 读取本课词条。以词头、释义、例句确定归属。保留括号、英美拼写和完整短语，不用文件名或词表顺序代替匹配。无法确认的词列出待核，保留原读音。
- 课程文件与课文共用 `output/listening/{课号}/`，跨册重名时增加册别目录。整轨存为 `{课号}-words.mp3`，逐词文件放在 `words/`，分析清单和转写放在 `review/words/`。保留用户原件。

## 工具链

使用 [scripts/split-word-audio.py](../../../scripts/split-word-audio.py) 的 `probe / transcribe / analyze / cut / verify`。优先复用本地 FFmpeg 和离线模型，不自动安装依赖或下载权重。

- 导出 MP3 需要带 **libmp3lame** 的 ffmpeg。LosslessCut 内置的 ffmpeg 只能分析、没有 MP3 编码器;脚本会自动挑选可用编码器,不要手动指定 LosslessCut 版本。
- 默认识别器需要 `faster-whisper` 和完整的 `~/.cache/rosie-word-split/fw-small` 模型。未缓存时脚本会尝试下载，优先改用已有的 [whisper.cpp 离线转写](../add-listening/SKILL.md#音频反查与人工确认)。保留原始结果，把真实词级时间转换成 `--asr` 缓存，顶层写入原 MP3 的 `source_sha256` 和 `segments`，每段含 `start/end/text/words`，每个词含 `w/s/e`，时间用秒。缺少本地识别能力时说明缺项，云端转写须另获授权。

## 流程

1. **analyze**:`python3 scripts/split-word-audio.py analyze 音频.mp3 -o manifest.json --asr asr.json`。产出候选单元、完整词级 ASR、检测到的语音 burst 列表。ASR 缓存按源文件 SHA-256 复用。换录音或使用无指纹的旧缓存时会重新转写。旧 manifest 需重新 analyze 并复核。
2. **审查 manifest(必须,不可跳过)**:候选只是启发式草稿(词前静音 ≥1.5s、时长 ≤1.5s、词后静音 ≥1.0s),逐条对照 `context` 与 `asr` 全文:
   - 对照原音保留每个教学单元的全部内容。**释义碎片可能通过启发式**（短促的释义词组同样满足间隔条件），将误判的候选从清单移除，原音保留在所属词的切片里。
   - 孤立短词常被误听:head for→"Headfall"、due→"Do you?"、spy→"SPOI"、capture→"Captcha"。用释义和例句反推正确单词,修正 `name`(小写下划线)。
   - 漏掉的单元从 ASR 全文补回;`name` 为空说明 ASR 时间戳漂移超阈值,按上下文推断。
   - `onset` 必须是 `speech` 数组里真实 burst 的起点,**不是 ASR 词时间戳**。
   - 确认首个 burst 对应首词。有片头且确实要略过时，选择真正首词的 onset，并设 `"skip_intro": true`。全部复核后把 `status` 从 `needs_review` 改为 `reviewed`。
3. **cut**:`python3 scripts/split-word-audio.py cut -m manifest.json -o 输出目录`。脚本强制校验:切点落在单元间静音内、onset 单调、连续覆盖;在临时目录完成所有切片后，一次发布 `NN_word.mp3` 和 `cut_report.json`。目标目录已有内容时，自动使用同级的 `输出目录-2`、`输出目录-3` 等。以命令末尾的 Published 路径为准。校验失败时修正 manifest 或减小 `--lead`,不要绕过。
4. **核对切片** 使用 `python3 scripts/split-word-audio.py verify 实际发布目录 --asr` 核对文件集合、时长、语音、前导静音和逐条转写。使用 whisper.cpp 时去掉 `--asr`，再用本地识别器逐个转写成品。确认词头、释义及例句完整，排查相邻单元串入，试听首尾和低置信片段。

## 单词读音接入

1. 将本课词库原值到实际切片相对路径的映射保存为 `review/word-map.json`，例如 `{"give (somebody) a ring":"words/10_give_somebody_a_ring.mp3"}`。以 `cut_report.json` 和实际发布目录为准。分别列出未匹配、缺录及重复候选，不因数量相等就按序绑定。
2. 整课单词录音使用 `words`，单个词使用 `'word:' + word.trim().toLowerCase()`。与 [SpeakButton](../../../packages/english/src/components/words/SpeakButton.tsx) 使用相同课文 key 和槽位。替换读音只更新该课已匹配的绑定，保留其他课的同名单词、词条 ID、学习进度、无关音轨和旧文件。
3. 按[课程音频发布](../add-listening/SKILL.md#课程音频发布)执行上传、合并绑定和回读。联动整课录入时把单词映射交给主流程统一保存，避免分别提交同一修订。重复执行时复用已核对的文件和绑定。

## 已知陷阱(全部实际踩过)

| 陷阱 | 事实 | 正确做法 |
|---|---|---|
| 只靠静音阈值分段 | 单元内停顿可达 2.3s,单元间最短仅 1.9s,区间重叠 | ASR 识别单元 + 声学 burst 定位,二者缺一不可 |
| 直接用 ASR 词时间戳做切点 | whisper 词级时间戳漂移可达 ~1.1s | onset 一律取 silencedetect burst 起点 |
| 候选列表当最终结果 | 释义碎片能通过全部启发式条件 | 逐条审查,见流程第 2 步 |
| ASR 没识别出首词 = 缺词 | whisper 常丢切片开头的孤立词 | 先查能量再下结论(见下) |
| 并发/残留模型下载 | tokenizer.json 截断、缓存只有 refs 没有权重 | 用脚本的校验下载,不手工拼缓存 |

首词能量检查（示例适用于约 1 秒前导静音，其他切片按报告中的 expected_lead 调整窗口）：

```bash
ffmpeg -ss 0.8 -t 1.2 -i 切片.mp3 -af volumedetect -f null - 2>&1 | grep mean_volume
```

能量只能帮助定位有声片段。若 ASR 漏掉首词，试听对应窗口，确认读出的单词及词头完整后再交付。

## 红线

- 跳过 manifest 审查直接 cut = 返工。
- 未完成成品核对的片段只列为待核，不替换线上读音。
- 切点不在静音内时强行导出 = 会切掉相邻单元的尾音或词头。
- 交付时按课给出文件数、本地目录、`cut_report.json` 和待核片段。课程接入另列映射、网盘路径、实际绑定数及保留原读音的词。
