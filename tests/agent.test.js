import test from "node:test";
import assert from "node:assert/strict";
import { plan, generate, types } from "../src/agent.js";
import { compile } from "../src/compiler.js";
test("composition, refinement and removal preserve previous versions", () => {
  const spec = plan("创建待办清单，添加番茄钟和笔记");
  assert.equal(spec.type, "tasks");
  assert.deepEqual(spec.modules, ["focus", "notes"]);
  const next = plan("紫色主题，标题改为查收，30分钟", { spec });
  assert.equal(next.title, "查收");
  assert.equal(next.minutes, 30);
  assert.equal(next.color, "#8554dc");
  assert.deepEqual(plan("去掉笔记", { spec: next }).modules, ["focus"]);
  assert.equal(spec.title, "任务清单");
  assert.throws(() => plan("无关操作", { spec }));
});
test("implicit intents", () => {
  assert.equal(plan("每天花了多少钱").type, "finance");
  assert.equal(plan("安排明天要做的事").type, "tasks");
  assert.equal(plan("四则运算").type, "calc");
});
test("safe output for untrusted titles", () => {
  for (const type of Object.keys(types)) {
    const html = compile({
      ...plan("任务"),
      type,
      title: "</script><script>alert(1)</script>",
    });
    assert.equal(html.match(/<script>/gi).length, 1);
    assert.ok(html.includes("&lt;/script&gt;"));
  }
});
test("rejects cleartext remote model endpoints", async () => {
  await assert.rejects(
    generate({ endpoint: "http://example.com" }, "test"),
    /HTTPS/,
  );
});
