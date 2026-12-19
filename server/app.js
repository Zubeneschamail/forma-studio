import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { chatMessages } from "../src/agent.js";
import {
  defaultRouterModel,
  fetchModels,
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
  ".jpg": "image/jpeg",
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

export function createFormaServer({
  routerConfig = async () => null,
  routerFetch = fetch,
  timeoutMs = 240000,
  dist = new URL("../dist/", import.meta.url),
}) {
  const session = randomBytes(32).toString("hex");
  let busy = false;
  let catalog, loading;
  async function listModels(refresh = false) {
    if (!refresh && catalog && catalog.expires > Date.now())
      return catalog.models;
    if (!loading) {
      loading = fetchModels(AbortSignal.timeout(15000), routerFetch)
        .then((models) => {
          catalog = { models, expires: Date.now() + 5 * 60 * 1000 };
          return models;
        })
        .finally(() => {
          loading = undefined;
        });
    }
    return loading;
  }

  async function handle(req, res) {
    const host = "127.0.0.1:" + req.socket.localPort;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (req.headers.host !== host) return failed(res, 403, "仅限本机访问。");

    if (
      req.url === "/api/openrouter/models" ||
      req.url === "/api/openrouter/models?refresh=1"
    ) {
      if (req.method !== "GET") return failed(res, 405, "仅支持 GET。");
      try {
        const models = await listModels(req.url.includes("?"));
        return reply(res, 200, { models });
      } catch {
        return failed(res, 502, "无法获取 OpenRouter 模型目录，请重试。");
      }
    }
    if (req.url !== "/api/openrouter/generate") {
      if (req.method !== "GET" && req.method !== "HEAD")
        return failed(res, 405, "请求方法不支持。");
      const path = req.url.split("?")[0];
      const file = path === "/" ? "/index.html" : path;
      if (
        !/^\/(index\.html|forma\.svg|silk\.webp|examples\/[a-z]+\.jpg|assets\/[a-zA-Z0-9_-]+\.(js|css|woff2|webp|svg))$/.test(
          file,
        )
      )
        return failed(res, 404, "未找到资源。");
      let data = await readFile(new URL(file.slice(1), dist));
      if (file === "/index.html") {
        const config = await routerConfig();
        const meta = ['<meta name="forma-session" content="' + session + '">'];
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
    const { prompt, previous, model } = data || {};
    if (!validRouterModel(model))
      return failed(res, 400, "请选择 OpenRouter 模型。");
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
      const settings = await routerConfig();
      if (!settings?.key)
        return failed(
          res,
          409,
          "服务端密钥未配置，请检查 .env.local 并刷新页面。",
        );
      // The free router remains usable during a catalog outage. Never switch models implicitly.
      if (model !== defaultRouterModel) {
        const models = await listModels();
        if (!models.some((entry) => entry.id === model))
          return failed(res, 400, "模型不在当前目录中，请刷新列表并重新选择。");
      }
      controller.signal.throwIfAborted();
      const html = await requestOpenRouter(
        {
          key: settings.key,
          model,
          chat: chatMessages(prompt, previous),
        },
        controller.signal,
        routerFetch,
      );
      if (html.length > maxCode)
        return failed(res, 502, "生成的页面过长，请缩小需求范围。");
      reply(res, 200, { html });
    } catch (error) {
      if (controller.signal.aborted)
        return failed(res, 504, "生成超时，请缩小需求范围后重试。");
      return failed(
        res,
        502,
        error instanceof RouterError
          ? error.message
          : "OpenRouter 服务异常，请检查本机配置。",
      );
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
        failed(res, 500, "无法加载资源，请运行 npm start 重新构建。"),
      );
    },
  );
}
