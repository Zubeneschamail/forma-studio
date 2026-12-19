import { createFormaServer } from "./app.js";
import { loadRouterConfig } from "./openrouter.js";

const port = 4317;
const server = createFormaServer({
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
