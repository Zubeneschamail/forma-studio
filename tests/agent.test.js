import test from "node:test";
import assert from "node:assert/strict";
import { chatMessages } from "../src/agent.js";
import { fetchModels, normalizeModels } from "../src/openrouter.js";
test("first prompt and source-only follow up", () => {
  assert.deepEqual(
    chatMessages("hello").map((x) => x.role),
    ["system", "user"],
  );
  assert.deepEqual(chatMessages("改成浅色", "<html/>").slice(1), [
    { role: "assistant", content: "<html/>" },
    { role: "user", content: "改成浅色" },
  ]);
});
test("catalog filters non-text models and distinguishes free, dynamic and fixed pricing", async () => {
  const row = {
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"],
    },
    pricing: { prompt: "0.000001", completion: "0.000003" },
  };
  const data = [
    { ...row, id: "demo/alpha" },
    { ...row, id: "demo/alpha" },
    { ...row, id: "demo/auto", pricing: { prompt: "-1", completion: "-1" } },
    { ...row, id: "demo/beta:free", pricing: { prompt: "0", completion: "0" } },
    {
      ...row,
      id: "openrouter/free",
      pricing: { prompt: "0", completion: "0" },
    },
    {
      ...row,
      id: "demo/image",
      architecture: {
        input_modalities: ["text"],
        output_modalities: ["image"],
      },
    },
    { ...row, id: "bad id" },
  ];
  const models = await fetchModels(undefined, async (url, options) => {
    assert.equal(url, "https://openrouter.ai/api/v1/models");
    assert.equal(options.headers, undefined);
    return Response.json({ data });
  });
  assert.deepEqual(
    models.map((m) => m.id),
    ["openrouter/free", "demo/beta:free", "demo/alpha", "demo/auto"],
  );
  assert.deepEqual(
    models.map((m) => m.free),
    [true, true, false, false],
  );
  assert.equal(models[2].input, 1);
  assert.equal(models[2].output, 3);
  assert.equal(models[3].input, null);
  assert.deepEqual(normalizeModels([]), []);
});
