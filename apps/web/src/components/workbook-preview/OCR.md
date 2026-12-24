# 练习册手写识别

浏览器首笔停顿后按需加载同源资源。不需要安装 Python 服务或运行 npm 安装命令。离线时能否加载页面和静态脚本仍取决于浏览器缓存。

## 资源来源

资源放在 `apps/web/public/workbook-ocr/v1/`，不从第三方站点运行脚本。

- [PaddlePaddle/PP-OCRv6_small_rec_onnx](https://modelscope.cn/models/PaddlePaddle/PP-OCRv6_small_rec_onnx) 的 `inference.onnx` 和 `inference.yml` 使用版本 `ba215b1cc49d9ed4459d161b96778e8643fe0c1f`。保留 Apache 2.0 许可文件。项目中的 `characters.json` 从配置的 `PostProcess.character_dict` 导出，按原序保留 18708 项。解码时另加首位 CTC 空白和末位空格。
- [ONNX Runtime Web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0) 的 `dist/ort.wasm.bundle.min.mjs`、`dist/ort-wasm-simd-threaded.mjs` 和 `dist/ort-wasm-simd-threaded.wasm` 使用相同版本，附 MIT 许可文件。单线程 WASM 运行在模块 Worker 中。
- 升级资源时同步更换目录版本、`packages/ui/src/handwriting-ocr.ts` 中的 Worker 地址与 `recognizer.mjs` 中的缓存名，避免跨版本混用字典和模型。缓存只包含静态资源，笔迹、转录和判分留在本次页面会话。

## 识别与判分

`packages/ui/src/handwriting-ocr.ts` 裁剪笔迹、等比缩放，输出 48 像素高的灰度图。Worker 实施三通道归一化、右侧补零和 CTC 解码。词语格全部有笔迹时另拼整词，只有字数吻合才取相应位置的证据。数字和运算符只保留相应字符。造句按一行读取。

`recognition.ts` 的置信阈值是样板初值，未按儿童笔迹校准。独立格、整词与轨迹意见不一致时可点选候选字。整词结果不能单独覆盖孩子写的字。手动确认后保留笔迹，重新书写会清除旧判定。

汉字格停笔 750 毫秒后在本地识别。固定答案的单字和词语题先核对识别字的笔画数，匹配后展示结果。已填位置符合同一答案时延迟 500 毫秒前进，否则可单格重写。自动前进不调用云端。

检查本题和批改本页共用自动判分策略。手动确认的字优先。单字和整词一致时沿用 0.60 的单字置信阈值，汉字只有单格 OCR 时要求 0.95。只有轨迹结果的汉字和低置信格在提交时按需补认。轨迹与单格 OCR 相互矛盾时，直接请学生确认。云端与独立字格意见不同也不计分。整词结果不能单独决定用字。手写转录不传参考答案。

只补认未确定的必写格，已确认、已得到明确回复（包括无法辨认）、仅自评和只供复核的内容不再发送。网络失败可重试。阅读作答和整区题图需要本页授权，授权操作本身不会发起请求。

练习册与语文默写共用笔迹制图、Paddle 客户端和服务端转录请求。语文判分规则单独维护，见 `packages/chinese/src/special/inkPolicy.ts`。
