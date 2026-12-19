import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { once } from "node:events";
import { createFormaServer } from "../server/app.js";

async function fixture(t, generate, timeoutMs) {
  const root = await mkdtemp(join(tmpdir(), "forma-test-"));
  const index = join(root, "index.html");
  await writeFile(index, "<html><head></head></html>");
  const server = createFormaServer({
    generate,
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
  const token = (await doc.text()).match(
    /name="forma-codex" content="([a-f0-9]+)"/,
  )[1];
  const url = origin + "/api/codex/generate";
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
      body: JSON.stringify(data),
    });
  return { origin, url, post };
}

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
    model: "ignore",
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
