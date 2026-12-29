<p align="center">
  <img src="extension/icon128.png" width="72" alt="行间译图标">
</p>
<h1 align="center">行间译 · LineRead</h1>
<p align="center">
  在网页段落下读译文，在 PDF 旁边看原文。<br>
  用 Chrome 内置模型在本机翻译，无需账号、API Key 或自建服务。
</p>
<p align="center">
  <a href="https://github.com/TimeoutY/LineRead/releases/latest"><strong>下载最新版</strong></a>
  · <a href="https://github.com/TimeoutY/LineRead/releases">版本记录</a>
  · <a href="#安装">安装</a>
  · <a href="#读一份-pdf">PDF 示例</a>
  · <a href="#离线与隐私">离线与隐私</a>
</p>

<table>
  <tr>
    <td width="69%"><img src="docs/web.png" alt="网页逐段对照，docker ps 和下方命令保留原样"></td>
    <td width="31%"><img src="docs/popup.png" alt="行间译面板，可选择语言、译文样式和按站点自动翻译"></td>
  </tr>
</table>

读技术文档时，行间译会保留原文、行内代码和代码块。向下滚动，后面的段落会接着翻译。只想查一个词时，选中它，点右键即可。

## 安装

需要 **桌面版 Google Chrome 138 或更高版本**。语言组合能否使用，取决于 Chrome 的模型支持和浏览器管理策略。

1. 打开[最新发布页](https://github.com/TimeoutY/LineRead/releases/latest)，在 **Assets** 中下载 `LineRead-版本号.zip`，解压到准备长期保留的位置。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，打开右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择解压后的 **`LineRead/`** 文件夹。打开这个文件夹就能看到 `manifest.json`。
4. 从工具栏的拼图菜单固定「行间译」。安装后请保留该文件夹。

**第一次翻译**　打开一篇英文文章，点击「行间译」。默认自动检测原文语言，译为简体中文。如果看到「准备语言包」，点击后在新标签页选择「开始准备」，保持准备页打开。Chrome 下载完成后，回到文章查看译文，必要时再点一次「双语阅读」。

## 日常使用

| 想做什么 | 怎么操作 |
| --- | --- |
| 整页只看译文 | 点击「整页翻译 · 仅看译文」，再次打开面板可切换为双语或恢复原文 |
| 开启双语阅读或恢复原文 | macOS 按 <kbd>⌥ Option</kbd> + <kbd>T</kbd>，Windows 和 Linux 按 <kbd>Alt</kbd> + <kbd>T</kbd> |
| 只翻译一句话 | 在网页上选中文字，右键选择「用行间译翻译选中文字」 |
| 调整译文样式 | 在面板中切换「竖线」「底色」「纯文本」，已显示的译文也会更新 |
| 指定原文语言 | 在面板中把「自动检测」改成对应语言，适合多语言网页 |
| 每次打开某个网站都翻译 | 打开「自动翻译此网站」并允许访问，下次打开该网站时生效 |

快捷键被占用时，可在 `chrome://extensions/shortcuts` 中重新设置。

### 在 X 上阅读

行间译按帖子和回复识别正文，保留原有换行，跳过昵称、账号、时间和互动按钮。滚动时会继续处理新加载的帖子。自动检测优先使用每条帖子的语言标记，缺少语言包时保留相应原文。

如果 X 已把中文帖子翻成英文，行间译处理的是当前显示的英文。点击 X 的「Show original」可以直接读到作者写的中文。

## 读一份 PDF

打开[美国能源部电池报告第 57 页](https://www.energy.gov/oe/articles/potential-benefits-high-power-high-capacity-batteries-january-2020#page=57)，点击「双语阅读 PDF」或按上面的快捷键。即使网址不以 `.pdf` 结尾，行间译也会尝试按文档类型识别。

![第 57 页实测，左侧是电池报告原页，右侧是本机生成的简体中文译文](docs/pdf.png)

- **对照阅读**　左侧保留原版面，右侧按段显示译文。点击「同步滚动」可切换两栏联动。
- **翻页定位**　用 <kbd>←</kbd> 和 <kbd>→</kbd> 翻页，或输入页码后按回车。链接中的 `#page=57` 指 PDF 文件的第 57 页，报告页脚印的是第 49 页。
- **打开本地文件**　在双语阅读器右上角点击「打开文件」，选择电脑上的 PDF。当前版本需要先从在线 PDF 进入阅读器。
- **核对原文**　扫描件需要先做 OCR，加密文档需要先解锁。多栏、表格和跨页句子可能分段有误，专业术语、公式和数值请对照左栏确认。

## 离线与隐私

**语言包就绪后，翻译已加载的内容可以断网进行。** 行间译只调用 Chrome 的 [Translator API](https://developer.chrome.com/docs/ai/translator-api)。本机模型不可用时会提示准备或重试，没有云端翻译备用接口。

| 环节 | 数据如何处理 |
| --- | --- |
| 准备模型 | Chrome 按需联网下载语言包。换语言或模型被清理后可能需要重新下载 |
| 阅读网页 | 网页照常从网站加载。译文在当前页面内显示，建议只在可信网站处理敏感内容 |
| 打开在线 PDF | 阅读器会向原网址重新请求完整文件，不附带登录凭据。加载完成后，翻页和翻译在本机进行 |
| 打开本地 PDF | 阅读器直接读取所选文件，用随扩展打包的 PDF.js 解析，无需上传文件 |
| 保存偏好 | 语言和样式保存在 `chrome.storage.local`，段落缓存只保留在内存中 |

默认由点击、快捷键或右键菜单触发当前页访问。只有开启网站自动翻译时才申请对应网站的持续访问权限。关闭该开关时，扩展会注销自动翻译脚本并请求移除该授权。

## 常见问题

**为什么浏览器内有些页面无法翻译？**

网页模式处理普通 HTTP 和 HTTPS 页面的主文档。Chrome 内部页面、扩展商店、跨域嵌入内容和图片中的文字不在支持范围内。输入框、代码块和标有 `translate="no"` 的区域会被跳过。

**浏览器能看 PDF，为什么双语阅读器打不开？**

原网站可能要求登录或临时授权。加载时请保留原始 PDF 标签页。如果读取失败，先把文档保存到电脑，再在阅读器中点「打开文件」。

**如何更新？**

下载新版并解压，用新版 `LineRead/` 内的文件更新原先加载的扩展目录，在 `chrome://extensions/` 中点击行间译的重新加载按钮，再刷新需要翻译的网页。

## 源码与依赖

```sh
git clone https://github.com/TimeoutY/LineRead.git
```

直接加载仓库中的 [extension/](extension/) 即可，无需安装依赖或构建。修改后重新加载扩展并刷新测试页。

| 入口 | 职责 |
| --- | --- |
| [popup.js](extension/popup.js) · [common.js](extension/common.js) | 语言设置、模型准备、文档识别 |
| [reader.js](extension/reader.js) · [auto.js](extension/auto.js) | 网页分段、动态内容、划词与自动翻译 |
| [background.js](extension/background.js) · [engine.js](extension/engine.js) | 接收翻译请求，在扩展的离屏文档中调用本机模型 |
| [pdf.js](extension/pdf.js) | 渲染原页、重组文本行、逐页翻译和同步滚动 |

## 发布新版本

将 [manifest.json](extension/manifest.json) 中的 `version` 更新为新版本号并提交。确认当前提交就是要发布的版本后，推送同版本的标签。例如，发布 `1.1.1` 时执行以下命令。

```sh
git tag v1.1.1
git push origin v1.1.1
```

[发布工作流](https://github.com/TimeoutY/LineRead/actions/workflows/release.yml) 只响应 `v主版本.次版本.修订号` 格式的标签。版本匹配后，它会打包扩展、许可证和安装说明，生成发布说明，并将 `LineRead-1.1.1.zip` 附到对应的 GitHub Release。版本不匹配时会停止发布。

## 许可证

行间译的原创代码和文档采用 [MIT 许可证](LICENSE)。

随扩展分发的 [PDF.js](https://github.com/mozilla/pdf.js) 及字体保留各自的许可文件，详见 [Apache 2.0](extension/pdfjs/LICENSE)、[Foxit](extension/pdfjs/standard_fonts/LICENSE_FOXIT) 和 [Liberation](extension/pdfjs/standard_fonts/LICENSE_LIBERATION)。
