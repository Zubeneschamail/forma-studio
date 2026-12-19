import { createFormaServer } from "./app.js";
import { findCodex, checkLogin, runCodex } from "./codex.js";
import { loadRouterConfig } from "./openrouter.js";

const bin = findCodex();
let generate;
try {
  await checkLogin(bin);
  generate = (request, signal) => runCodex(bin, request, signal);
} catch (error) {
  console.error(
    error.code === "ENOENT"
      ? "未找到 Codex CLI，请安装 Codex 或设置 FORMA_CODEX_BIN 指向可执行文件。"
      : "无法确认 Codex 登录状态，请执行 codex login 后重试。",
  );
  console.log("本机 Codex 已停用，仍可使用 OpenRouter 和本地生成。");
}

const port = 4317;
const server = createFormaServer({
  generate,
  routerConfig: loadRouterConfig,
});
server.on("error", (error) => {
  console.error(
    error.code === "EADDRINUSE"
      ? "端口 4317 已被占用，请检查是否已经启动 Forma。"
      : "服务启动失败。",
  );
  process.exitCode = 1;
});
server.listen(port, "127.0.0.1", () => {
  console.log("Forma · 本机工作台 http://127.0.0.1:" + port + "/");
});
