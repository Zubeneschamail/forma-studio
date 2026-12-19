import { test, expect } from "@playwright/test";

// Explicit opt-in only. This test uses the local account for two real generations.
test.use({ launchOptions: { channel: "chrome" } });
test("generate, interact and revise through the local Codex CLI", async ({
  page,
}) => {
  test.skip(
    process.env.FORMA_LIVE_CODEX !== "1",
    "Requires a running npm run codex server and account quota",
  );
  test.setTimeout(540000);
  await page.goto("http://127.0.0.1:4317/");
  await expect(page.getByRole("button", { name: "本机 Codex" })).toBeVisible();
  const frame = page.frameLocator('iframe[title="应用预览"]');
  async function send(prompt, count) {
    const input = page.getByLabel("需求描述");
    await input.fill(prompt);
    await input.press("Enter");
    await expect(
      page.getByText(count + " 个版本").or(page.locator(".response .error")),
    ).toBeVisible({ timeout: 250000 });
    expect(await page.locator(".response .error").allTextContents()).toEqual(
      [],
    );
  }
  await send(
    "制作一个极简的掷骰子计数工具，标题为「掷骰记录」。页面上仅有一个写着「掷一次」的按钮和一个 id 为 count 的数字，数字初始为 0，每点击一次按钮数字加 1。用 window.forma 保存并恢复次数。使用完整 HTML，代码简洁。",
    1,
  );
  const count = frame.locator("#count");
  await frame.getByRole("button", { name: "掷一次" }).click();
  await expect(count).toHaveText("1");
  await page.reload();
  await expect(count).toHaveText("1");
  await send(
    "保留原有按钮、数字 id 和保存方式，再加一个「归零」按钮，点击后把次数设为 0 并保存。",
    2,
  );
  await expect(count).toHaveText("1");
  await frame.getByRole("button", { name: "归零" }).click();
  await expect(count).toHaveText("0");
  await expect(page.getByText(/本机 Codex 已/)).toHaveCount(2);
});
