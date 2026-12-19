import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
test.use({ launchOptions: { channel: "chrome" } });
const url = process.env.DEMO_URL || "http://localhost:4173/";
test.beforeEach(async ({ page }) => {
  await page.route("**/api/codex/generate", (route) => route.abort());
  await page.route("**/api/openrouter/generate", (route) => route.abort());
  await page.route("https://openrouter.ai/api/**", (route) => route.abort());
  await page.goto(url);
  // Never spend account quota during the regular regression suite.
  if (await page.locator('meta[name="forma-codex"]').count()) {
    await page.getByText("模型设置").click();
    await page.getByRole("button", { name: "本地生成" }).click();
    await page.getByText("保存设置").click();
  }
});
const send = async (p, s) => {
  const input = p.getByLabel("需求描述");
  await input.fill(s);
  await input.press("Enter");
};
const preview = (p) => p.frameLocator('iframe[title="应用预览"]');
test("OpenRouter direct mode uses its own transient key and supports revisions", async ({
  page: p,
}) => {
  test.skip(
    !!(await p.locator('meta[name="forma-openrouter"]').count()),
    "This workspace is configured for server use",
  );
  const requests = [];
  await p.route("https://openrouter.ai/api/v1/chat/completions", (route) => {
    const req = route.request();
    requests.push({
      auth: req.headers().authorization,
      body: req.postDataJSON(),
    });
    return route.fulfill({
      json: {
        choices: [
          {
            message: {
              content:
                "<html><body><button>版本 " +
                requests.length +
                "</button></body></html>",
            },
          },
        ],
      },
    });
  });
  await p.getByText("模型设置").click();
  const dialog = p.getByRole("dialog");
  await dialog.getByRole("button", { name: "OpenRouter", exact: true }).click();
  await expect(dialog.getByLabel("OpenRouter 模型 ID")).toHaveValue(
    "openrouter/free",
  );
  await expect(dialog.getByText("保存设置")).toBeDisabled();
  await dialog.getByLabel("OpenRouter API Key").fill("mock-browser-token");
  await dialog.getByText("保存设置").click();
  await send(p, "生成按钮");
  await expect(preview(p).getByText("版本 1")).toBeVisible();
  await send(p, "改个名字");
  await expect(preview(p).getByText("版本 2")).toBeVisible();
  expect(requests).toHaveLength(2);
  expect(requests[0].auth).toBe("Bearer mock-browser-token");
  expect(requests[0].body.model).toBe("openrouter/free");
  expect(requests[1].body.messages[1].content).toContain("版本 1");
  expect(JSON.stringify(requests[1].body)).not.toContain("mock-browser-token");
  await p.reload();
  await p.getByLabel("生成设置").click();
  await dialog.getByRole("button", { name: "OpenRouter", exact: true }).click();
  await expect(dialog.getByLabel("OpenRouter API Key")).toHaveValue("");
});
test("create, interact, persist, revise, restore, export and reopen", async ({
  page: p,
  context,
}, info) => {
  await send(p, "做一个蓝色待办清单，添加番茄钟");
  const frame = preview(p);
  await frame.getByPlaceholder("添加任务…").fill("买水果");
  await frame.getByText("添加", { exact: true }).click();
  await expect(frame.getByText("买水果")).toBeVisible();
  await p.reload();
  await expect(frame.getByText("买水果")).toBeVisible();
  await send(p, "改为深色，标题改为晚间计划");
  await expect(frame.getByRole("heading", { name: "晚间计划" })).toBeVisible();
  await expect(frame.getByText("买水果")).toBeVisible();
  await p.getByText("版本记录").click();
  await p.getByRole("button", { name: "恢复" }).click();
  await expect(frame.getByRole("heading", { name: "任务清单" })).toBeVisible();
  await expect(p.getByText("3 个版本")).toBeVisible();
  await frame.getByText("专注时钟", { exact: true }).first().click();
  await frame.getByText("开始专注").click();
  await expect(frame.getByText("24:59")).toBeVisible();
  const saving = p.waitForEvent("download");
  await p.getByText("导出 HTML").click();
  const file = info.outputPath("app.html");
  await (await saving).saveAs(file);
  const other = await context.newPage();
  await other.goto(pathToFileURL(file).href);
  await expect(other.getByPlaceholder("添加任务…")).toBeVisible();
  await expect(other.getByText("买水果")).toHaveCount(0);
  await p.getByLabel("返回首页").click();
  await p.locator(".tile").first().click();
  await expect(frame.getByText("买水果")).toBeVisible();
});
test("model adapter repairs a failing page once, via mock responses", async ({
  page: p,
}) => {
  let calls = 0;
  await p.route("https://api.openai.com/**", async (route) => {
    calls++;
    await route.fulfill({
      json: {
        choices: [
          {
            message: {
              content:
                "<html><head><title>测试</title></head><body>" +
                (calls === 1
                  ? '<script>throw Error("bad")</script>'
                  : "<button>已修复</button>") +
                "</body></html>",
            },
          },
        ],
      },
    });
  });
  await p.getByText("模型设置").click();
  await p.getByText("大模型 API").click();
  await p.getByText("保存设置").click();
  await send(p, "做一个按钮");
  await expect(preview(p).getByText("已修复")).toBeVisible();
  expect(calls).toBe(2);
});
test("mobile, code edit and run", async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 820 });
  await p.getByText("山野旅行官网").click();
  await preview(p).getByText("探索路线", { exact: false }).click();
  await preview(p).getByText("收藏", { exact: true }).first().click();
  await expect(preview(p).getByText("已收藏")).toBeVisible();
  await p.getByText("代码", { exact: true }).click();
  await p.getByLabel("应用源码").fill("<h1>自定义页面</h1>");
  await p.getByText("保存运行").click();
  await expect(preview(p).getByText("自定义页面")).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
});
test("finance and module data remain isolated across projects", async ({
  page: p,
}) => {
  await p.getByText("个人财务看板").click();
  const frame = preview(p);
  await frame.getByPlaceholder("项目名称").fill("午餐");
  await frame.getByPlaceholder("金额，支出填负数").fill("-20");
  await frame.getByText("记一笔").click();
  await expect(frame.getByText("¥ 9,220.00")).toBeVisible();
  await p.getByLabel("返回首页").click();
  await expect(
    p.getByRole("heading", { name: "把想法，变成应用" }),
  ).toBeVisible();
  await send(p, "创建一个记账应用");
  await expect(frame.getByText("¥ 9,240.00")).toBeVisible();
  await expect(frame.getByText("午餐")).toHaveCount(0);
});
