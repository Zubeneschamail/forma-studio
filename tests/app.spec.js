import { test, expect } from "@playwright/test";
import { pathToFileURL } from "node:url";
test.use({ launchOptions: { channel: "chrome" } });
const url = process.env.DEMO_URL || "http://localhost:4173/";
const api = "https://openrouter.ai/api/v1/";
const catalog = ["openrouter/free", "mock/coder:free", "mock/paid"].map(
  (id, i) => ({
    id,
    name: ["Free Models Router", "Coder Free", "Code Plus"][i],
    context_length: 128000,
    architecture: { input_modalities: ["text"], output_modalities: ["text"] },
    pricing:
      i === 2
        ? { prompt: "0.000001", completion: "0.000004" }
        : { prompt: "0", completion: "0" },
  }),
);
const send = async (p, s) => {
  const input = p.getByLabel("需求描述");
  await input.fill(s);
  await input.press("Enter");
};
const frame = (p) => p.frameLocator('iframe[title="应用预览"]');
const reply = (route, html) =>
  route.fulfill({ json: { choices: [{ message: { content: html } }] } });
test.beforeEach(async ({ page: p }) => {
  await p.route("**/api/openrouter/generate", (r) => r.abort());
  await p.route(api + "**", (r) => r.abort());
  await p.route(api + "models", (r) => r.fulfill({ json: { data: catalog } }));
  await p.goto(url);
});
async function open(p) {
  await p.getByLabel(/^选择模型 /).click();
  await expect(p.getByRole("dialog")).toBeVisible();
}
async function configure(p, id) {
  await open(p);
  await p.getByLabel("OpenRouter API Key").fill("mock-browser");
  if (id) await p.locator('.model-item[title="' + id + '"]').click();
  await p.getByText("保存设置").click();
}
test("search, free filter, pricing and key lifetime", async ({ page: p }) => {
  await send(p, "请保留输入");
  await expect(p.getByText("保存设置")).toBeDisabled();
  await expect(p.locator(".model-item")).toHaveCount(3);
  await p.getByRole("searchbox", { name: "搜索模型" }).fill("mock");
  await expect(p.locator(".model-item")).toHaveCount(2);
  await expect(p.getByText("$1 / $4", { exact: true })).toBeVisible();
  await p.getByText("仅免费").click();
  await expect(p.locator(".model-item")).toHaveCount(1);
  await p.locator(".model-item").click();
  await p.getByLabel("OpenRouter API Key").fill("mock-browser");
  await p.getByText("保存设置").click();
  await expect(p.getByLabel("需求描述")).toHaveValue("请保留输入");
  await p.reload();
  await expect(p.getByLabel("选择模型 mock/coder:free")).toBeVisible();
  await open(p);
  await expect(p.getByLabel("OpenRouter API Key")).toHaveValue("");
  expect(
    await p.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
  ).not.toContain("mock-browser");
});
test("templates, revisions and errors always use the selected OpenRouter model", async ({
  page: p,
}) => {
  const requests = [];
  await p.route(api + "chat/completions", (route) => {
    requests.push({
      auth: route.request().headers().authorization,
      body: route.request().postDataJSON(),
    });
    if (requests.length === 3)
      return route.fulfill({ status: 429, json: { error: { code: 429 } } });
    return reply(
      route,
      "<html><body><h1>版本 " + requests.length + "</h1></body></html>",
    );
  });
  await configure(p, "mock/coder:free");
  await p.getByText("山野旅行官网").click();
  await expect(frame(p).getByText("版本 1")).toBeVisible();
  await open(p);
  await p.locator('.model-item[title="mock/paid"]').click();
  await p.getByText("保存设置").click();
  await send(p, "修改名称");
  await expect(frame(p).getByText("版本 2")).toBeVisible();
  await send(p, "再试");
  await expect(p.locator(".error")).toContainText("频繁");
  await expect(frame(p).getByText("版本 2")).toBeVisible();
  expect(requests.map((r) => r.body.model)).toEqual([
    "mock/coder:free",
    "mock/paid",
    "mock/paid",
  ]);
  expect(requests[0].body.messages.at(-1).content).toContain("徒步路线");
  expect(requests[1].body.messages[1].content).toContain("版本 1");
  expect(requests.every((r) => r.auth === "Bearer mock-browser")).toBe(true);
  expect(JSON.stringify(requests[0].body)).not.toContain("mock-browser");
});
test("preview, persistence, rollback, export and isolated projects", async ({
  page: p,
  context,
}, info) => {
  let requests = 0;
  await p.route(api + "chat/completions", (route) => {
    requests++;
    return reply(
      route,
      "<html><head><title>清单</title></head><body><h1>清单 " +
        requests +
        '</h1><input placeholder="记录"><script>const i=document.querySelector("input");i.value=window.forma.load()||"";i.oninput=()=>window.forma.save(i.value)</script></body></html>',
    );
  });
  await configure(p);
  await send(p, "清单");
  const row = frame(p).getByPlaceholder("记录");
  await row.fill("水果");
  await p.reload();
  await expect(row).toHaveValue("水果");
  await configure(p);
  await send(p, "新版");
  await expect(frame(p).getByText("清单 2")).toBeVisible();
  await p.getByText("版本记录").click();
  await p.getByRole("button", { name: "恢复" }).click();
  await expect(frame(p).getByText("清单 1")).toBeVisible();
  await expect(row).toHaveValue("水果");
  const saving = p.waitForEvent("download");
  await p.getByText("导出 HTML").click();
  const file = info.outputPath("app.html");
  await (await saving).saveAs(file);
  const other = await context.newPage();
  await other.goto(pathToFileURL(file).href);
  await expect(other.getByPlaceholder("记录")).toHaveValue("");
  await p.getByLabel("返回首页").click();
  await expect(
    p.getByRole("heading", { name: "把想法，变成应用" }),
  ).toBeVisible();
  await send(p, "新的清单");
  await expect(row).toHaveValue("");
});
test("mobile editor and retry after unavailable catalog", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 375, height: 812 });
  await p.route(api + "models", (r) => r.abort(), { times: 1 });
  await open(p);
  await p.getByText("重新加载").click();
  await expect(p.locator(".model-item")).toHaveCount(3);
  await p.getByLabel("OpenRouter API Key").fill("mock-browser");
  await p.getByText("保存设置").click();
  await p.route(api + "chat/completions", (r) =>
    reply(r, "<html><body><button>首页</button></body></html>"),
  );
  await send(p, "首页");
  await expect(frame(p).getByText("首页")).toBeVisible();
  await p.getByText("代码", { exact: true }).click();
  await p.getByLabel("应用源码").fill("<h1>自定义页面</h1>");
  await p.getByText("保存运行").click();
  await expect(frame(p).getByText("自定义页面")).toBeVisible();
  expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
});
