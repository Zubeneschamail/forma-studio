import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { chatMessages } from "../src/agent.js";
import {
  requestOpenRouter,
  RouterError,
  validRouterModel,
} from "../src/openrouter.js";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};
const maxBytes = 512 * 1024;
const maxCode = 200000;

function reply(res, status, data) {
  if (res.destroyed) return;
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function failed(res, status, error) {
  reply(res, status, { error });
}

async function readRequest(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) return;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function explain(error) {
  const log = String(error.stderr || "");
  if (/not logged|unauthorized|sign in|login required|401/i.test(log))
    return "Codex 登录已失效，请在终端运行 codex login 后重试。";
  if (/usage limit|rate limit|quota|429/i.test(log))
    return "Codex 额度不足或请求过于频繁，请稍后重试。";
  if (/failed to connect|network|stream disconnected|reconnecting/i.test(log))
    return "本机 Codex 无法连接模型服务，请检查网络后重试。";
  if (error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER")
    return "Codex 输出过长，请缩小生成范围。";
  return "本机 Codex 生成失败，请检查 CLI 版本和登录状态。";
}

export function createFormaServer({
  generate,
  routerConfig = async () => null,
  routerFetch = fetch,
  timeoutMs = 240000,
  dist = new URL("../dist/", import.meta.url),
}) {
  const session = randomBytes(32).toString("hex");
  let busy = false;

  async function handle(req, res) {
    const host = "127.0.0.1:" + req.socket.localPort;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.headers.host !== host) return failed(res, 403, "仅限本机访问。");

    const router = req.url === "/api/openrouter/generate";
    if (!router && req.url !== "/api/codex/generate") {
      if (req.method !== "GET" && req.method !== "HEAD")
        return failed(res, 405, "请求方法不支持。");
      const path = req.url.split("?")[0];
      const file = path === "/" ? "/index.html" : path;
      if (
        !/^\/(index\.html|forma\.svg|silk\.webp|assets\/[a-zA-Z0-9_-]+\.(js|css|woff2|webp|svg))$/.test(
          file,
        )
      )
        return failed(res, 404, "未找到资源。");
      let data = await readFile(new URL(file.slice(1), dist));
      if (file === "/index.html") {
        const config = await routerConfig();
        const meta = ['<meta name="forma-session" content="' + session + '">'];
        if (generate) meta.push('<meta name="forma-codex" content="enabled">');
        if (config) {
          const id = validRouterModel(config.model) ? config.model : "invalid";
          meta.push('<meta name="forma-openrouter" content="' + id + '">');
        }
        data = data
          .toString("utf8")
          .replace("</head>", meta.join("") + "</head>");
      }
      res.writeHead(200, { "Content-Type": mime[extname(file)] });
      return res.end(data);
    }

    if (req.method !== "POST") return failed(res, 405, "仅支持 POST。");
    if (
      req.headers.origin !== "http://" + host ||
      req.headers["x-forma-session"] !== session
    )
      return failed(res, 403, "请在本机工作台刷新页面后重试。");
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      return failed(res, 415, "仅支持 JSON。");
    if (Number(req.headers["content-length"]) > maxBytes)
      return failed(res, 413, "请求过长，请精简应用源码。");

    const data = await readRequest(req).catch(() => null);
    if (res.destroyed) return;
    if (data === undefined)
      return failed(res, 413, "请求过长，请精简应用源码。");
    const { prompt, previous } = data || {};
    if (
      typeof prompt !== "string" ||
      !prompt.trim() ||
      prompt.length > 9000 ||
      (previous !== undefined &&
        (typeof previous !== "string" || previous.length > maxCode))
    )
      return failed(res, 400, "请输入有效需求，上一版源码最多 20 万字符。");
    if (busy) return failed(res, 429, "本机服务正在生成，请等待当前任务结束。");

    busy = true;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    res.once("close", cancel);
    const timer = setTimeout(cancel, timeoutMs);
    try {
      let html;
      if (router) {
        const settings = await routerConfig();
        if (
          !settings?.key ||
          !validRouterModel(settings.model) ||
          settings.model !== data.model
        )
          return failed(
            res,
            409,
            "OpenRouter 配置缺失或已更改，请检查 .env.local 并刷新页面。",
          );
        html = await requestOpenRouter(
          {
            key: settings.key,
            model: settings.model,
            chat: chatMessages(prompt, previous),
          },
          controller.signal,
          routerFetch,
        );
      } else {
        if (!generate) return failed(res, 503, "未启用本机 Codex。");
        html = await generate({ prompt, previous }, controller.signal);
      }
      if (html.length > maxCode)
        return failed(res, 502, "生成的页面过长，请缩小需求范围。");
      reply(res, 200, { html });
    } catch (error) {
      if (controller.signal.aborted)
        return failed(res, 504, "生成超时，请缩小需求范围后重试。");
      if (router)
        return failed(
          res,
          502,
          error instanceof RouterError
            ? error.message
            : "OpenRouter 服务异常，请检查本机配置。",
        );
      failed(res, 502, explain(error));
    } finally {
      clearTimeout(timer);
      res.off("close", cancel);
      busy = false;
    }
  }

  return createServer(
    { requestTimeout: 15000, headersTimeout: 10000 },
    (req, res) => {
      handle(req, res).catch(() =>
        failed(res, 500, "无法加载资源，请运行 npm run codex 重新构建。"),
      );
    },
  );
}
