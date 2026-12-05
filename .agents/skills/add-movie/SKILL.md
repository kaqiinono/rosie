---
name: add-movie
description: Use when preparing local videos for Rosie's 电影剧场, including processing the /Users/meinuo/rosie/movie inbox, converting RMVB or MKV to MP4, extracting MP3 or subtitles, or invoking $add-movie.
---

# 准备电影剧场文件

交付可手动上传的本地 MP4、MP3 和可提取的 SRT。用户负责后续上传、绑定和上架。到交付本地文件为止。

1. 从用户指定路径或 `/Users/meinuo/rosie/movie` 读取原片及外挂字幕。默认扫描目录当前层。以 `ffprobe` 读取视频、音轨、字幕轨及语言标签。保留原始文件。默认把 MP4、MP3 和 SRT 写到各自原片所在目录。同名 RMVB 或 MKV 与已生成的 MP4 并存时，沿用原片作为输入，核对并复用已有产物。
2. 维持同一原片的文件名前缀和时间轴。生成 H.264/AAC 的 `片名.mp4` 和 `片名.mp3`，MP3 与 MP4 使用同一条音轨。单音轨直接处理。多音轨选用户指定的轨道，或按明确的原声标签选择。无法可靠判断时询问。已有兼容 MP4 可直接复用。用户明确要给已入库的 MKV 或 RMVB 准备兼容副本时，使用 `片名.playback.mp4`。
3. 优先保留同剪辑的现有外挂字幕，否则提取内嵌文字轨为 SRT。已确认语言的单一字幕用 `片名.en.srt` 或 `片名.zh.srt`，同语言多轨或标签不明时保留轨道标识。纯图像字幕和烧录字幕无法直接转换为文字 SRT。用户提供单视频百度分享链接时，可用现有脚本把播放器已有的 AI 字幕导出到本地。字幕缺失时交付其他产物并明确标记缺失。
4. 复用 [影视工具](../../../scripts/tools/movie/README.md) 中的 `convert-audio.sh`、`make-theater-playback.py` 和 `baidu-share-subtitles.py`。转换器默认在输入旁写文件，需要时在输出目录下创建临时工作目录，用指向原片的符号链接作为输入。按所需格式调用 FFmpeg，避免附带转码。已有产物先核对，失败的转换保留错误信息，完整结果再移入输出目录。
5. 确认输出可读取，并核对音视频时长和字幕轨来源。按影片列出产物绝对路径及未能提取的字幕。
