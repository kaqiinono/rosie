# 从练习册原稿导入

使用 Python 3、Poppler 的 pdftoppm 和 pdftotext，网盘备份另用 Node 24。命令在项目根执行。先把同批的原稿放在单独目录。

```sh
python3 scripts/tools/workbook/import.py "/path/to/source" scripts/tools/workbook/g2a.json
node --env-file=apps/web/.env.local scripts/tools/workbook/backup.mjs "/path/to/source" ypiapdlbtwbvtpnwlvbx scripts/tools/workbook/g2a.json
```

清单为书目数组。每本书填写稳定的 `id`、`title`、`subject`（语文或数学）和默认 `stage`。一年级上册用 `g1a`，下册用 `g1b`，依此类推到 `g6b`。册号和页键不随归类调整。

同一本书的部分专项属于其他册次时，给该书增加 `groupStages`。键须与目录中的 `group` 完全相同，覆盖同组所有页。下面的例子将一组练习单独放入一下。

```json
{
  "subject": "数学",
  "stage": "g2a",
  "groupStages": { "专项 1 · 1～6 的表内乘、除法": "g1b" }
}
```

仅改已导入书目的册次、学科、标题或专项归类时，编辑原清单后运行以下对应命令。此模式沿用目录里的题图和页码，无需源文件。若标题含学科前缀，须与 subject 一致。

```sh
python3 scripts/tools/workbook/import.py --stages-only scripts/tools/workbook/g2a.json
python3 scripts/tools/workbook/import.py --stages-only scripts/tools/workbook/g2a-cn-special.json
```

PDF 清单的 file 是相对源目录递归查找的文件名模式，必须唯一。start 和 end 为正文在 PDF 中的自然页，均包含。文件重名时分目录处理。每本书可选 keyFile，缺省在原书找答案。

- chinese 适合本批空白、答案逐页配对且有可提取文字层的语文练习。按中文大题标题切分，从答案页的字格提取词。不同字体、坐标或版式需调整规则或提供手工切分。
- 二上语文《期末综合练习》使用 `"continuous":true`，导入时全册合为一组，保留原页键、题图和答案。学生按上次保存的位置继续练习，不再按天安排。源 PDF 仍使用原文件名。
- single 与 columns 适合扫描件。sections 每行依次为起始页、组名、参考答案页码列表。各组按目录顺序每天一组。columns 默认双栏，从 threeFrom 起按三栏切。分区程序在行间空白中找切线，不保证一道题一个区域。
- photos 适合逐页配对的 JPEG。见 [字音字形专项清单](g2a-cn-special.json) 和 [易错字、形近字、同音字专项清单](g2a-cn-confusables.json)。按清单中的文件名放好图片，用该清单代替导入命令中的 g2a.json。photos 数组顺序决定页码，每页的 group、image、answer 分别指定专项、空白卷和答案。横向答案可设 `rotateAnswer` 为 `90`（顺时针）或 `-90`（逆时针），仅在显示时旋转。原图直接存入受保护目录，备份脚本按目录上传同一份 JPEG。
- 照片页可用 regions 分区，或设置 `"choices":true` 并在 `packages/workbook/src/chinese-choices.ts` 等题型文件按作答顺序登记整页题目。点选题填写 options，单字手写题填写 `kind: 'hanzi'` 并省略 options。混合页的两种题都在同一数组登记，逐空判分。
- [二上笔顺专项](g2a-cn-strokes.json) 的原件为 `笔顺1.jpg` 和 `笔顺1答案.jpg`。答案显示时逆时针旋转 90 度。新增组时按原卷顺序追加照片页，在 `packages/workbook/src/stroke-choices.ts` 登记字、指定笔序和四个不同笔画，并在 Web 的 `workbook/StrokeExercise.tsx` 补齐新增笔形的 SVG 路径。
- [二上重点词语和阅读理解](g2a-cn-practice.json) 从 `practice/` 导入。词语页的 `words` 按原卷顺序登记 `[答案,[x,y,w,h]]`，坐标使用 714 × 1010，保留全部 50 词。阅读页以 `"reading":true` 标明整篇配套的结构化题目，无答案图时不填 `answer`。按篇编号，第七篇展示名取自文中角色，原卷末两篇均印为「九」，目录按顺序编为九和十。
- [二上日积月累](g2a-cn-accumulation.json) 使用 `日积月累1.jpg`、`日积月累1答案.jpg`、`日积月累2.jpg`、`日积月累2答案.jpg`。第一组照片按清单逆时针转正。目录只存两组原卷与答案图，正式题组和文字题见 [日积月累专项训练](../../../packages/workbook/AGENTS.md#二上语文日积月累专项训练)。
- 需要转向、分页或合并照片时，`image` 和 `answer` 可以使用 `{"rotation":-90,"parts":[["甲.jpg",0.6,1],["乙.jpg",0,0.3]]}`。文件名须唯一且不含通配符。正数顺时针，负数逆时针。每段在转正后按起止高度占比截取，省略范围即整张。导入器调用 Node 和 Web 项目中 Next.js 使用的 sharp，把各段按顺序合到同一张受保护的题图中。再次导入相同原件和参数时沿用已生成的图片。单独运行备份脚本时，须传入同一批次清单和原件目录，以便同时备份这些 JPEG 原件和题图。
- overrides 按自然页字符串键覆盖 refs 或 regions。每个区域形如 `["题目名",[x,y,w,h]]`，题面归一到 714 × 1010，覆盖时要给该页全部题区。samples 只供首批三个原型使用。人工点选题的坐标和答案见 packages/workbook/src/choices.ts，阅读页标记在同包 index.ts。
- 空白 PDF 的隐形文字层可能含错误答案。只发布栅格图，逐题判分需要检查图示、题号和答案是否对应。分区切断或题意存疑时可在 /admin/workbook 写勘误或暂停开放。
- 订正已发布内容时保留题号、格子键及原图。在 packages/workbook/src/corrections.ts 按页键记录核对提示，按原始 regions 下标标注有歧义或缺材料的区域。同页跨区可用 split 保留自评。选择题在 choices.ts 以 ? 标识待复核。逐格题还须同步修改 workbook/material.ts 或 workbook-preview/sheets.ts 的判分规则，不能只改提示。

导入按源文件摘要、页码和像素高度复用已渲染的 JPEG，最后原子写入合并目录。渲染器或版式变化时使用新册号，避免覆盖历史练习。题图由 apps/web/workbook-library 随应用部署，受鉴权 API 保护。网盘路径为 /airosie/project/workbooks/。PDF 和 JPEG 经读回核对才写目录快照，3 路并发，失败退避重试两次。中断后重跑，已有同名不同内容的文件会阻止覆盖。只有同一共享账号且已核实完整旧快照时才可传 WORKBOOK_PRIOR（旧目录的完整 SHA-256），以复用已核对的图片。新增书目时请保留已发布书的本地图片。

二上首批包含语文空白和答案各 27 页、数学专项 P2–38 和答案 P39–47、数学备考 P3–38 和答案 P2、39。封面目录随 PDF 备份，不算练习。字音字形另有 4 页原卷和 4 页配套答案。
