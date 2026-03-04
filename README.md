🌐 AI 英中翻译器 (Chrome Local AI Translator)
这是一个基于 Chrome 内置 AI（本地大模型）开发的轻量级浏览器扩展。它提供完全离线的英中双向翻译服务，无需调用任何外部 API，无需联网即可极速运行。对于经常需要查阅英文技术文档的开发者或日常的英语学习者来说，这是一款兼具效率与隐私的得力工具。

✨ 核心特性 (Features)
🤖 Chrome 内置 AI 驱动：直接调用 Chrome 浏览器底层的本地 AI 引擎，响应极速。

🔒 100% 本地离线运行：无需网络连接，翻译过程完全在本地完成，彻底告别隐私泄露风险。

↔️ 便捷的双向翻译：支持英语 (EN) 与中文 (ZH) 的相互转换，单次支持高达 2000 字符的段落翻译。

🖱️ 页面划词选中翻译：内置“翻译当前页面选中文字”功能，在阅读长篇英文文章或文档时，一键翻译选中文本，无需频繁复制粘贴。

⚡ 极简设计：UI 直观清爽，即用即走。

📸 界面预览 (Screenshots)

<img width="529" height="717" alt="image" src="https://github.com/user-attachments/assets/0dd9eb17-217f-485c-a53f-d5a4563c3fa0" />



🛠️ 安装与使用 (Installation & Usage)
环境要求
由于本项目依赖 Chrome 的内置 AI 功能，请确保您的 Chrome 浏览器版本支持并已开启相关实验性 API（例如Prompt API for Gemini Nano）：

详细步骤请阅读：https://developer.chrome.com/docs/ai/built-in?hl=zh-cn


手动安装步骤
克隆本仓库到本地：

务必配置好Built-in AI后进行操作！！！

打开 Chrome 浏览器，进入扩展程序管理页面：chrome://extensions/



在右上角开启 “开发者模式” (Developer mode)。

点击左上角的 “加载已解压的扩展程序” (Load unpacked)。

选择您刚刚克隆的项目文件夹，即可完成安装。

💡 开发背景 (Background)
随着端侧 AI 算力的提升，让大语言模型在本地浏览器运行成为可能。本项目旨在探索 Chrome 本地 AI 的实际应用场景。相比于传统的云端翻译插件，本地翻译不仅能实现零延迟的丝滑体验，还能完美解决内网开发环境或无网状态下的翻译需求。

🤝 参与贡献 (Contributing)
欢迎提交 Issue 和 Pull Request！如果您对优化 UI、增加更多语种支持或提升翻译上下文连贯性有任何好想法，随时欢迎交流。
