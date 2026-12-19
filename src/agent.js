import { requestOpenRouter } from "./openrouter.js";

export const systemPrompt = `You are Forma, a web app engineer. Build or revise the requested application. Respond ONLY with a full self-contained HTML document (doctype through </html>) containing a descriptive <title>, responsive polished CSS and functional inline JavaScript. Use Chinese unless asked otherwise. No markdown, remote resources, network calls, external links or forms. The iframe is sandboxed. For persistence use window.forma.load() (returns JSON data or null) and window.forma.save(data), never localStorage. Use textContent for untrusted input. Preserve existing features and data on revision. Do not include the host persistence bridge itself.`;
export function chatMessages(prompt, previous) {
  return [
    { role: "system", content: systemPrompt },
    ...(previous ? [{ role: "assistant", content: previous }] : []),
    { role: "user", content: prompt },
  ];
}
export async function generate(config, prompt, previous, signal) {
  const { session, model, key } = config;
  if (!session) {
    const raw = await requestOpenRouter(
      { key, model, chat: chatMessages(prompt, previous?.html) },
      signal,
    );
    return parsePage(raw, prompt);
  }
  const res = await fetch("/api/openrouter/generate", {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Forma-Session": session,
    },
    body: JSON.stringify({ prompt, previous: previous?.html, model }),
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok || typeof result.html !== "string")
    throw Error(result.error || "本机服务不可用，请重新启动并刷新页面。");
  return parsePage(result.html, prompt);
}

function parsePage(raw, prompt) {
  const html = raw.match(
    /(?:<!doctype html>\s*)?<html\b[\s\S]*?<\/html>/i,
  )?.[0];
  // Small HTML documents can legally omit the body tag.
  if (
    !html ||
    !/<(?:body|main|section|div|button|canvas|article|h1|p|input|form|svg)\b/i.test(
      html,
    )
  )
    throw Error("未收到完整 HTML，请重试或缩小需求范围。");
  return {
    html,
    title:
      html.match(/<title>([^<]+)<\/title>/i)?.[1]?.slice(0, 50) ||
      prompt.slice(0, 20),
  };
}
