# 中文故事导入

中文书籍沿用 `StorySeries` → `StoryVolume` → `StoryChapter`。校对好的分册数据放在 `packages/english/src/utils/story-chinese-volumes`，由 `story-chinese-classics.ts` 登记。每册 JSON 包含书名、作者、简介和章节。章节概要与正文分开保存。

## 提取中文 PDF

- 二十一世纪出版社的彩绘注音版通过 `extract-chinese-stencil.py` 读取正文字符位置，再还原同页使用图形绘制的标点和拼音。指定已核对的 PDF 正文起止页和章节数。输出包含实际空白正文页及原版拼音覆盖率。`chinese-stencil-glyphs.json` 是这些版本的图形字形表。遇到新字形时，对照原页确认再补表。
- 另五个版本由 `extract-chinese-outlined.py` 提取。`aesop`、`andersen`、`grimm`、`magic-house` 使用 PDF 书签和正文标题定边界。`helen-keller` 使用目录页码和实际标题，并保留能与正文逐字对齐的拼音。《格林童话全集》的句内标点按页面位置排序。
- 运行提取脚本时使用装有 `pdfplumber`、`pypdf` 和 Pillow 的 Python 环境，并准备 Poppler 的 `pdftotext`。草稿和临时页图留在工作目录。对照原页校对正文起止、同页多篇及跨页衔接。

```bash
python3 scripts/tools/stories/extract-chinese-stencil.py "$source_pdf" "$draft" \
  --first-page 10 --last-page 225 --chapters 40
python3 scripts/tools/stories/extract-chinese-outlined.py grimm "$source_pdf" "$draft"
```

## 整理数据

给图形字形草稿补上 `title`、`author` 和 `description`。准备一个按章节顺序排列的概要字符串数组。将 pinyin-pro 3.27.0 的 JS 模块放在导入工作目录，作为参数传给生成器。原有注音优先，其他汉字按正文语境补注。拼音数组按段落内 UTF-16 位置对齐。校对多音字、专名和稿件中的原书缺字。

```bash
node scripts/tools/stories/prepare-chinese-story.mjs \
  --input "$draft" --summaries "$summaries" \
  --output "$volume_json" --pinyin-module "$pinyin_module"
```

| 二十一世纪出版社版本 | PDF 正文页 | 章节 |
|---|---:|---:|
| 格列佛游记（注音版） | 10–225 | 40 |
| 绿野仙踪 | 8–225 | 14 |
| 昆虫记（注音版） | 10–225 | 35 |
| 海底两万里（注音版） | 10–225 | 31 |
| 汤姆叔叔的小屋（注音版） | 7–224 | 15 |
| 尼尔斯骑鹅旅行记 | 8–225 | 23 |
| 列那狐的故事 | 10–225 | 38 |
| 小王子 | 8–225 | 27 |

保留原版章节名和稳定的 `key`。概要只提炼当前篇目。原版注音与自动补注都位于正文之外，读者切换拼音时继续使用原句书签。

## 泰戈尔诗集

书架入口 `zh-tagore-poems` 对应本地 `泰戈尔.pdf`（万卷出版公司，2008 年，ISBN 978-7-80759-194-8）。数据按 PDF 页序分为五集。

| 分集 | PDF 正文页 | 首数 |
|---|---:|---:|
| 吉檀迦利 | 11–78 | 59 |
| 园丁集 | 81–144 | 85 |
| 飞鸟集 | 147–210 | 325 |
| 流萤集 | 213–260 | 252 |
| 新月集 | 263–303 | 39 |

正文从 PDF 的文字层按字体和位置提取。《流萤集》PDF 第 219、246、251、252 页的 `4O`、`I78`、`2O5`、`2O7` 按原书顺序录为 40、178、205、207。第 302 页为整页插图。诗歌数据保留《吉檀迦利》的分行，拼音为自动补注。
