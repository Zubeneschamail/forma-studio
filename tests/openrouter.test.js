import test from "node:test";
import assert from "node:assert/strict";
import { requestOpenRouter, defaultRouterModel } from "../src/openrouter.js";

test("OpenRouter handles HTTP and in-stream failures without relaying private details", async () => {
  const input = { key: "mock-token", model: defaultRouterModel, chat: [] };
  for (const [status, code, expected] of [
    [401, 401, /密钥无效/],
    [402, 402, /余额/],
    [200, 429, /限流|频繁/],
    [503, 503, /提供商/],
  ]) {
    const request = async () =>
      Response.json(
        { error: { code, message: "private response" } },
        { status },
      );
    await assert.rejects(
      requestOpenRouter(input, undefined, request),
      (e) =>
        expected.test(e.message) && !e.message.includes("private response"),
    );
  }
  await assert.rejects(
    requestOpenRouter(input, undefined, async () =>
      Response.json({
        choices: [{ finish_reason: "length", message: { content: "partial" } }],
      }),
    ),
    /长度/,
  );
  await assert.rejects(
    requestOpenRouter(input, undefined, async () =>
      Response.json({ choices: [] }),
    ),
    /未收到/,
  );
  await assert.rejects(requestOpenRouter({ ...input, key: "" }), /API Key/);
  await assert.rejects(
    requestOpenRouter({ ...input, model: "https://example.com" }),
    /模型 ID/,
  );
});
