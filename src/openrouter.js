export const defaultRouterModel = "openrouter/free";
export const validRouterModel = (model) =>
  typeof model === "string" &&
  model.length <= 160 &&
  /^[~a-z0-9_.-]+\/[a-z0-9_.:+~-]+$/i.test(model);

const messages = {
  400: "请检查模型 ID 或缩短输入内容。",
  401: "密钥无效，请检查 API Key。",
  402: "可用额度不足，请检查余额或切换免费模型。",
  403: "请求被拒绝，请检查密钥权限和模型的数据策略。",
  404: "模型不可用，请检查模型 ID 和提供商设置。",
  408: "上游请求超时，请稍后重试。",
  413: "输入过长，请缩短需求或精简上一版源码。",
  429: "请求过于频繁或免费额度已用完，请稍后重试。",
  502: "模型服务暂时异常，请稍后重试。",
  503: "当前没有可用的模型提供商，请稍后重试。",
};

// Never forward provider diagnostics, which may contain submitted content.
export class RouterError extends Error {
  constructor(message) {
    super("OpenRouter · " + message);
  }
}

export async function requestOpenRouter(
  { key, model, chat },
  signal,
  request = fetch,
) {
  if (!key) throw new RouterError("请先配置 API Key。");
  if (!validRouterModel(model))
    throw new RouterError("模型 ID 应为「提供商/模型名」。");
  let res;
  try {
    res = await request("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      redirect: "error",
      credentials: "omit",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
        "X-OpenRouter-Title": "Forma Studio",
      },
      body: JSON.stringify({
        model,
        messages: chat,
        stream: false,
        max_tokens: 8192,
      }),
    });
  } catch {
    signal?.throwIfAborted();
    throw new RouterError("网络连接失败，请检查网络后重试。");
  }
  const body = await res.json().catch(() => null);
  signal?.throwIfAborted();
  const choice = body?.choices?.[0];
  const error = body?.error || choice?.error;
  if (!res.ok || error) {
    const code = res.ok ? Number(error?.code) : res.status;
    throw new RouterError(messages[code] || "请求失败，请检查配置后重试。");
  }
  if (choice?.finish_reason === "length")
    throw new RouterError("输出达到长度上限，请精简需求后重试。");
  const text = choice?.message?.content;
  if (typeof text !== "string" || !text.trim())
    throw new RouterError("未收到网页代码，请重试或切换模型。");
  return text;
}
