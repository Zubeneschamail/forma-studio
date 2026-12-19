import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { once } from "node:events";
import { createFormaServer } from "../server/app.js";

async function fixture(t, generate, timeoutMs, router) {
  const root = await mkdtemp(join(tmpdir(), "forma-test-"));
  const index = join(root, "index.html");
  await writeFile(index, "<html><head></head></html>");
  const server = createFormaServer({
    routerConfig: async () => ({ key: "test", model: "openrouter/free" }),
    routerFetch: async (_, options) => {
      const { messages } = JSON.parse(options.body);
      const content = await generate(
        {
          prompt: messages.at(-1).content,
          previous: messages.length === 3 ? messages[1].content : undefined,
        },
        options.signal,
      );
      return Response.json({ choices: [{ message: { content } }] });
    },
    ...router,
    timeoutMs,
    dist: pathToFileURL(root + "/"),
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    server.closeAllConnections();
    await unlink(index);
    await rmdir(root);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  const doc = await fetch(origin);
  assert.equal(doc.headers.get("x-frame-options"), "DENY");
  const html = await doc.text();
  const token = html.match(/name="forma-session" content="([a-f0-9]+)"/)[1];
  const url = origin + "/api/openrouter/generate";
  const post = (data, headers = {}, signal) =>
    fetch(url, {
      method: "POST",
      signal,
      headers: {
        Origin: origin,
        "X-Forma-Session": token,
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify({ model: "openrouter/free", ...data }),
    });
  return { origin, url, post, html };
}

test("OpenRouter keeps credentials server-side and checks the requested model against the catalog", async (t) => {
  const key = "mock-server-token";
  let settings = { key, model: "openrouter/free" };
  const requests = [];
  const { origin, post, html } = await fixture(t, undefined, 5000, {
    routerConfig: async () => settings,
    routerFetch: async (url, options) => {
      if (url.endsWith("/models")) {
        assert.equal(options.headers, undefined);
        return Response.json({
          data: [
            {
              id: "other/valid",
              architecture: {
                input_modalities: ["text"],
                output_modalities: ["text"],
              },
            },
          ],
        });
      }
      requests.push({ url, options });
      return Response.json({
        choices: [{ message: { content: "<html><body>完成</body></html>" } }],
      });
    },
  });
  assert.ok(!html.includes(key));
  assert.match(html, /forma-openrouter" content="openrouter\/free/);
  assert.equal(
    (await fetch(origin + "/api/codex/generate", { method: "POST" })).status,
    405,
  );
  assert.equal((await fetch(origin + "/.env.local")).status, 404);
  const body = {
    prompt: "换颜色",
    previous: "<html>previous</html>",
    model: "other/valid",
    key: "ignored",
    endpoint: "https://example.com",
  };
  assert.equal((await post(body, { Origin: "null" })).status, 403);
  assert.equal((await post({ ...body, model: "not/listed" })).status, 400);
  assert.equal((await post(body)).status, 200);
  assert.equal(requests.length, 1);
  const [{ url, options }] = requests;
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(options.headers.Authorization, "Bearer " + key);
  assert.equal(options.redirect, "error");
  assert.doesNotMatch(options.body, /mock-server-token|ignored/);
  const sent = JSON.parse(options.body);
  assert.equal(sent.model, "other/valid");
  assert.deepEqual(
    sent.messages.map((x) => x.role),
    ["system", "assistant", "user"],
  );
  assert.equal(sent.messages[1].content, body.previous);
  assert.equal(sent.messages[2].content, body.prompt);
  settings = null;
  assert.equal((await post(body)).status, 409);
  assert.equal(requests.length, 1);
});

test("restrict access to the local workbench and only forward page input", async (t) => {
  const calls = [];
  const { origin, url, post } = await fixture(t, async (data) => {
    calls.push(data);
    return "<html><body>ok</body></html>";
  });
  const input = { prompt: "继续修改", previous: "<html></html>" };
  assert.equal((await fetch(origin + "/.private/test.md")).status, 404);
  assert.equal((await fetch(origin + "/server/start.js")).status, 404);
  assert.equal((await fetch(url, { method: "OPTIONS" })).status, 405);
  assert.equal(
    (await post(input, { Origin: "https://example.com" })).status,
    403,
  );
  assert.equal((await post(input, { Origin: "null" })).status, 403);
  assert.equal(
    (await post(input, { "X-Forma-Session": "invalid" })).status,
    403,
  );
  assert.equal(
    (await post(input, { "Content-Type": "text/plain" })).status,
    415,
  );
  assert.equal((await post({ prompt: " " })).status, 400);
  assert.equal((await post({ prompt: "x", previous: 42 })).status, 400);
  assert.equal((await post({ prompt: "x".repeat(530000) })).status, 413);
  const res = await post({
    ...input,
    endpoint: "ignore",
    key: "ignore",
    data: "ignore",
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
  assert.equal((await res.json()).html, "<html><body>ok</body></html>");
  assert.deepEqual(calls, [input]);
});

test("concurrency limit, disconnect cancellation and sanitized errors", async (t) => {
  const started = Promise.withResolvers();
  const stopped = Promise.withResolvers();
  const { post } = await fixture(t, async ({ prompt }, signal) => {
    if (prompt === "fail")
      throw Object.assign(new Error("private details"), {
        stderr: "private details",
      });
    started.resolve();
    await once(signal, "abort");
    stopped.resolve();
    signal.throwIfAborted();
  });
  const controller = new AbortController();
  const pending = post({ prompt: "first" }, {}, controller.signal);
  await started.promise;
  assert.equal((await post({ prompt: "second" })).status, 429);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  await stopped.promise;
  const res = await post({ prompt: "fail" });
  assert.equal(res.status, 502);
  assert.doesNotMatch(await res.text(), /private details/);
});

test("timeout aborts generation and releases the slot", async (t) => {
  const { post } = await fixture(
    t,
    async ({ prompt }, signal) => {
      if (prompt === "short") return "<html><body>ok</body></html>";
      await once(signal, "abort");
      signal.throwIfAborted();
    },
    40,
  );
  assert.equal((await post({ prompt: "long" })).status, 504);
  assert.equal((await post({ prompt: "short" })).status, 200);
});
