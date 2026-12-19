import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { defaultRouterModel, validRouterModel } from "../src/openrouter.js";

// Re-read on refresh and generation. Never copy .env.local into process.env or Vite.
export async function loadRouterConfig() {
  let local = {};
  try {
    local = parseEnv(
      await readFile(new URL("../.env.local", import.meta.url), "utf8"),
    );
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const key = (
    process.env.OPENROUTER_API_KEY ||
    local.OPENROUTER_API_KEY ||
    ""
  ).trim();
  if (!key) return null;
  const model = (
    process.env.OPENROUTER_MODEL ||
    local.OPENROUTER_MODEL ||
    defaultRouterModel
  ).trim();
  if (!validRouterModel(model)) return { error: true };
  return { key, model };
}
