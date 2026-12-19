import { createFormaServer } from "./app.js";
import { findCodex, checkLogin, runCodex } from "./codex.js";

const bin = findCodex();
try {
  await checkLogin(bin);
} catch (error) {
  console.error(
    error.code === "ENOENT"
      ? "未找到 Codex CLI，请安装 Codex 或设置 FORMA_CODEX_BIN 指向可执行文件。"
      : "无法确认 Codex 登录状态，请执行 codex login 后重试。",
  );
  process.exit(1);
}

const port = 4317;
const server = createFormaServer({
  generate: (request, signal) => runCodex(bin, request, signal),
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
  console.log("Forma · Codex 本机工作台 http://127.0.0.1:" + port + "/");
});
