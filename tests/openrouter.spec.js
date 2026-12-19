import { test, expect } from "@playwright/test";
import { once } from "node:events";
import { createFormaServer } from "../server/app.js";

test.use({ launchOptions: { channel: "chrome" } });
test("configured OpenRouter keeps the mock secret server-side and repairs once", async ({
  page,
}) => {
  let configured = false,
    calls = 0;
  const server = createFormaServer({
    generate: async () => {
      throw Error("unexpected Codex invocation");
    },
    routerConfig: async () =>
      configured ? { key: "mock-protected", model: "openrouter/free" } : null,
    routerFetch: async (_, options) => {
      expect(options.headers.Authorization).toBe("Bearer mock-protected");
      calls++;
      const content =
        calls === 1
          ? "<script>throw Error('repair')</script>"
          : "<button>已修复</button>";
      return Response.json({
        choices: [
          { message: { content: "<html><body>" + content + "</body></html>" } },
        ],
      });
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.route("https://openrouter.ai/**", (route) => route.abort());
    const posts = [];
    page.on("request", (req) => {
      if (req.method() === "POST")
        posts.push([req.url(), req.postData(), req.headers()]);
    });
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    const dialog = page.getByRole("dialog");
    async function choose() {
      await page.getByRole("button", { name: "模型设置" }).click();
      await dialog
        .getByRole("button", { name: "OpenRouter", exact: true })
        .click();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    }
    await choose();
    await expect(page.getByLabel("OpenRouter API Key")).toBeVisible();
    configured = true;
    await page.reload();
    await choose();
    await expect(page.getByLabel("OpenRouter API Key")).toHaveCount(0);
    await expect(page.getByLabel("OpenRouter 模型 ID")).not.toBeEditable();
    expect(await page.content()).not.toContain("mock-protected");
    await page.getByText("保存设置").click();
    await page.reload();
    await expect(
      page.getByText("OpenRouter · openrouter/free · 本机服务端"),
    ).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.getByLabel("需求描述").fill("做一个按钮");
    await page.getByLabel("发送需求").click();
    await expect(
      page.frameLocator('iframe[title="应用预览"]').getByText("已修复"),
    ).toBeVisible();
    expect(posts).toHaveLength(2);
    expect(posts.every((x) => x[0].endsWith("/api/openrouter/generate"))).toBe(
      true,
    );
    expect(calls).toBe(2);
    expect(JSON.stringify(posts)).not.toContain("mock-protected");
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
