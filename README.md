# Forma · 对话式应用工作台

[在线体验 Forma](https://forma.zubeneschamali.space/) · [OpenRouter 密钥管理](https://openrouter.ai/settings/keys) · [OpenRouter 模型目录](https://openrouter.ai/models)

用自然语言生成和修改可以交互的单页应用。新建应用、灵感模板、多轮修改和启动错误修复都使用 OpenRouter 的 Chat Completions 接口。预览、编辑源码、恢复版本和导出 HTML 在浏览器中完成，无需调用模型。

## 开始使用

1. 点击「模型设置」或输入框左下角的模型名。在线版需要输入自己的 OpenRouter API Key，密钥只保存在当前页面内存中，刷新后会清空。配置了服务端密钥的本机工作台无需在浏览器中输入密钥。
2. 搜索厂商、模型名称或模型 ID。点击「仅免费」筛选，选中一行后点击「保存设置」。浏览器只记住模型 ID，模型选择也适用于接下来打开的项目。
3. 发送「做一个可锁定单个颜色的随机配色工具」，再发送「加入配色历史，支持一键恢复」。已连接时点击灵感模板会立即发送示例需求，卡片图片仅供参考。
4. 在预览中操作，切换手机视图检查布局。可以手动编辑源码、恢复历史版本或导出独立 HTML。

## 模型与费用

- 从 [OpenRouter 模型 API](https://openrouter.ai/docs/api_reference/models) 加载支持文本输入和文本输出的模型。列表缓存 5 分钟，可手动刷新。价格按每百万输入和输出 token 展示，实际费用和可用性以提供商及账号设置为准。
- 初始选择为 [免费自动路由](https://openrouter.ai/docs/guides/routing/routers/free-router) `openrouter/free`，OpenRouter 会选择可用的免费模型。希望指定模型时可以选择具体模型 ID。付费模型会使用账号余额。模型不可用时会提示错误，Forma 不会自行切换到其他模型。
- 本轮需求和上一版 HTML 将发送给 OpenRouter 及其模型提供商。启动检查报错时，同一路由会收到失败页面和错误摘要，最多追加一次修复请求。不要在提示词或源码中填入隐私或密钥。

## 本机服务

使用 Node.js 22.12+。在项目根目录创建 Git 已忽略的 `.env.local`，将密钥填入第一行。不要使用 `VITE_` 前缀。

```dotenv
OPENROUTER_API_KEY=
OPENROUTER_MODEL=openrouter/free
```

```sh
npm ci
npm start
```

打开 [本机工作台](http://127.0.0.1:4317/)。进程环境变量优先于文件配置，修改文件后刷新即可。可选的 `OPENROUTER_MODEL` 只设置初始模型，界面中已保存的选择优先。服务只监听本机回环地址，校验 Host、Origin 和服务会话标识，核对请求中的模型 ID，同时只处理一个生成请求。请勿将本机服务反向代理到公网。

GitHub Pages 只发布静态文件，访客的浏览器直连 OpenRouter。公开站与本机工作台的项目和模型偏好分别存储。

## 实现与边界

- React + Vite。模型选择在 `src/ModelPicker.jsx`，模型目录和对话请求在 `src/openrouter.js`，提示词与网页提取在 `src/agent.js`。本机 Node.js 服务位于 `server/`。
- 新版 HTML 先在空数据沙箱中检查启动错误，成功后才保存。检查不能证明业务逻辑正确，无法完全隔离死循环或恶意页面跳转。请只运行可信代码。
- 应用通过 `window.forma.load()` 和 `window.forma.save(data)` 存取数据。IndexedDB 按项目隔离数据和版本。恢复版本只回滚代码，导出不附带预览数据。清除浏览器站点数据会删除项目。

## 开发与测试

```sh
npm test
npm run build
npm run preview -- --port 4173
# 另开终端，需安装 Chrome
npm run e2e
```

浏览器测试使用模拟的 OpenRouter 请求，覆盖模型选择、版本修改、数据保存、导出、移动布局和自动修复。可用环境变量 `DEMO_URL` 指定静态站地址。推送 main 后 GitHub Actions 运行单元测试、构建并发布 Pages。

