# 田字格笔画名称

## 数据范围

生成器读取本地一下、二上、二下的字表、诗句、日积月累和看拼音写词语，以及专项题库的一上已学写字表。这里的字集只决定哪些字有笔画名称，课内认写要求仍由教材进度决定。

共涉及 1,672 个不同汉字、14,758 笔。全部有名称，其中原先暂缓的 21 个字已逐字对照规范原图和应用中线。其余字以数据比对为主，未逐字人工校订。

## 本轮 21 字的教学范围

按[一下](src/utils/g1b/lesson-chars.ts)、[二上](src/utils/g2a/summary-textbook.ts)、[二下](src/utils/g2b/lesson-chars.ts)的认写字表归类，教材版本和核对范围见[三册核对记录](UNIT-SUMMARY.md#三册核对记录)。同一个字先认后写时按首次要求会写的册次列一次。

| 册次 | 本册新增会写 | 截至二下只要求会认 | 出现在古诗中，未列入三册认写表 |
| --- | --- | --- | --- |
| 一下 | 吹《春夏秋冬》、欢《动物儿歌》 | 疑、盆、藏 | — |
| 二上 | 次《我要的是葫芦》、歌《雪孩子》 | 凝、欲、漱、袋、软、德 | [蓑《江雪》](src/utils/g2a/poems.ts) |
| 二下 | 砍《青蛙卖泥塘》 | 咨、寓、掀、罩、饮 | [鸢《村居》](src/utils/g2b/poems.ts) |

专项会写字只从当课写字表选字。诗文默写保留原句，按题目所在单元标记尚未学写的位置。例如二上第一单元《梅花》的「凌寒独自开」，「自、开」已学写，「独」到第七单元才要求会写，「凌、寒」截至二下仍未列入写字表。

## 本轮核对记录

逐一比对教育部 [GF 0023—2020 原表](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/t20210318_520473.html)的分步图、五类编码和应用字形。以下页码为 PDF 文件页，笔序从 1 开始。细分名称同时参考部件写法和[折笔规范表](https://www.moe.gov.cn/ewebeditor/uploadfile/2015/01/12/20150112170016626.pdf#page=9)。

| 名称 | 字和笔序 | 依据 |
| --- | --- | --- |
| 横钩 | 次 4、欢 4、吹 5、饮 5、软 6、砍 7、咨 4、掀 9、欲 9、歌 12、漱 12 | [欠字旁第二笔](https://r3-ndr.ykt.cbern.com.cn/edu_product/esp/assets_document/7ca54092-9f89-4e9f-9111-50b4578e69e9.pkg/pdf.pdf#page=49)，原表第 35、39、49、54、78、136、163、249、282、420、440 页 |
| 横撇、横钩 | 疑 8、10，凝 10、12 | [疑](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=435)和[凝](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=511)的右上「龴」起笔为[横撇](https://www.zcdian.com/bishun/uhw2hx.html)，右下「疋」起笔为[横钩](https://bkso.baidu.com/item/%E7%96%91/4753262) |
| 提 | 寓 11 | [第 357 页](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=357)，右上提，应用中线较平 |
| 竖 | 盆 5、罩 1、蓑 2 | [皿](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=157)、[罒](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=386)、[艹](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=371)的左竖，书写时可略微倾斜 |
| 竖折 | 藏 6、14 | [第 520 页](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=520)，两处均有明确折角，后一处是「臣」末笔 |
| 斜钩 | 袋 4、鸢 2 | [袋](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=278)和[鸢](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=78)中的「弋」写得较宽，仍为斜钩 |
| 竖 | 德 5 | [第 471 页](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=471)（印刷页 465，字表序号 3272）原图第五笔标 2。两份细分表都作撇，以原表为准。第 13 笔是「心」的卧钩 |

对受字形宽高、倾角影响的笔画及「德」的分歧，生成器用 `REVIEWED` 限定字、笔序和对应中线指纹。其余笔画仍逐一经过原有比对。

## 核对依据

- 名称用语参照统编语文一年级上册 2024 年修订版第 109 页[《常用笔画名称表》](https://studylib.net/doc/28120556/一年级-语文-上册)，参见[人教社修订说明](https://www.pep.com.cn/bks/xxyw/jzjd/202505/W020250531413572751916.pdf#page=2)。
- 逐字编码取自 [cnchar-order 3.2.6](https://registry.npmjs.org/cnchar-order/-/cnchar-order-3.2.6.tgz)，保留 [MIT 许可](CNCHAR-LICENSE.txt)。生成器只读取其中的 JSON 字面量和许可证。
- 以 [order.tsv](https://github.com/takushun-wu/han-ideographs-stroke-order/blob/main/order.tsv)（CC0，Git blob `41c07f0d46e08d554ff389275f833c1b9db87645`）比对笔数和五类笔顺编码。五类编码见教育部[《通用规范汉字笔顺规范》](https://hudong.moe.gov.cn/jyb_xwfb/moe_2082/siju/yywzxxgls/ztzl_yywzgfbz/202103/W020210318300204215237.pdf#page=7)，仅凭这一编码无法区分「横」和「提」等细分笔画。
- 用 [stroke2vec 的逐笔表](https://github.com/taishan1994/stroke2vec/blob/main/data/char_with_num_and_stroke.json)（Git blob `3e319de653c236ab211483c9eb114522d681a0bc`）交叉比对，原表不随应用发布。两份细分表可能同源，都有合并笔形的情况。生成器的 `FORMS` 按字、按出现次序区分横撇和横钩、竖折和竖弯等，未能确定的记作 `?`。轨迹方向检查只用于排除冲突。
- 本机《现代汉语词典》第 7 版「书写 → 标准笔顺」用于抽看「凌」的 10 笔分解图。图中标有笔序，未提供逐笔文字名称。

## 字形和判定

应用与生成器使用 `hanzi-writer-data@2.0.1`。该版[「盖」](https://m.cidianwang.com/bihua/u76d6.htm)第 5、6 笔应为竖、横，[「滚」](https://www.ihandian.com/zidian/zi-6eda.html)第 6、7 笔应为撇、点。`orderedCharacter` 仅在原始中线序列指纹匹配时同步调整轮廓、中线和部首索引。演示、跟写判定和对照共用调整后的数据。

`stroke-names.json` 中每个字的前 8 位是调整后中线序列的十六进制指纹，后面每一位对应一笔。运行时核对指纹和笔数，字形不匹配时不显示名称。动画和批改不依赖名称。

## 更新

从上面的链接取得三个原始文件。在仓库根目录执行以下命令，输入路径按实际位置填写。

```bash
python3 packages/chinese/scripts/generate-stroke-names.py \
  cnchar-order-3.2.6.tgz order.tsv char_with_num_and_stroke.json
```

脚本覆盖 `src/utils/stroke-names.json` 和 `CNCHAR-LICENSE.txt`，输出暂缓的字和笔序。字形版本变化时，先重新核对 `SWAPS` 和相应的原始中线。上游已更正的字要移除对应调整。
