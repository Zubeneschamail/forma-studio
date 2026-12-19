import { classify } from "./classifier.js";
import { requestOpenRouter } from "./openrouter.js";
export const types = {
  travel: ["山野旅行", "路线收藏"],
  finance: ["收支账本", "记账与统计"],
  focus: ["专注时钟", "计时与休息"],
  tasks: ["任务清单", "任务筛选"],
  notes: ["灵感笔记", "记录与搜索"],
  shop: ["精选商店", "购物车"],
  site: ["个人作品集", "作品浏览"],
  habit: ["习惯打卡", "每日进度"],
  calc: ["计算器", "四则运算"],
};
const intents = {
  finance:
    /账|财务|开支|收入|消费|预算|记帐|理财|支出|finance|expense|budget|数据看板/i,
  focus: /专注|倒计时|计时器|番茄|pomodoro|timer/i,
  habit: /习惯|打卡|喝水|健身|habit/i,
  tasks: /待办|清单|任务|todo|kanban|to-do/i,
  notes: /笔记|便签|日记|备忘|notes?|memo/i,
  calc: /计算器|calculator/i,
  shop: /商店|商场|商城|商铺|购物|商品|电商|咖啡|shop|store/i,
  travel: /旅|徒步|山野|户外|路线|探险|travel|hiking/i,
  site: /网站|首页|主页|官网|个人主页|作品|博客|介绍|展示|落地页|portfolio|landing|blog/i,
};
const colors = {
  蓝: "#3666fa",
  紫: "#8554dc",
  粉: "#db5793",
  红: "#db4444",
  橙: "#ed6b31",
  黄: "#e5ac24",
  青: "#009d9a",
  绿: "#199865",
};
const labels = {
  tasks: "任务清单",
  notes: "笔记",
  focus: "番茄钟",
  finance: "账本",
  habit: "习惯打卡",
  calc: "计算器",
  shop: "商店",
  travel: "旅行",
  site: "个人主页",
};
export function plan(input, previous) {
  const before = previous?.spec;
  const color =
    input.match(/#[a-f0-9]{6}/i)?.[0] ||
    colors[
      input.match(/[蓝紫粉红橙黄青绿](?=色|调|系|主题|风格|$|白|黑)/)?.[0]
    ];
  const dark = /深色|暗色|夜间|暗黑|黑色|黑底|dark/i.test(input)
    ? true
    : /白色|浅色|明亮|亮色|白底|light/i.test(input)
      ? false
      : undefined;
  const title =
    input
      .match(
        /(?:标题|名字|名称|取名|命名|叫做|名为|叫)(?:改成|改为|换成|设置为|设为|为|是|成|：|:)?\s*[“「"《]?([^，。！？；、”」"》\n,]{1,32})/,
      )?.[1]
      ?.trim() || input.match(/[“「《"](.{1,30}?)[”」》"]/)?.[1];
  const minutes = Number(input.match(/(\d{1,3})\s*分钟/)?.[1]);
  const hide = !!before && /去掉|隐藏|删除|移除|不要/.test(input);
  let kinds = Object.keys(intents)
    .filter((k) => intents[k].test(input))
    .sort((a, b) => input.search(intents[a]) - input.search(intents[b]));
  if (kinds.length > 1) kinds = kinds.filter((k) => k !== "site");
  if (!before && !kinds.length) kinds = [classify(input)].filter(Boolean);
  if (/带.*的(待办|任务|清单)/.test(input) && kinds.includes("tasks"))
    kinds = ["tasks", ...kinds.filter((k) => k !== "tasks")];
  let type = before?.type || kinds[0] || "site";
  if (
    before &&
    /换成|改成|改为/.test(input) &&
    !title &&
    !hide &&
    !color &&
    kinds.length &&
    !/添加|加上/.test(input)
  )
    type = kinds[0];
  let modules = before?.type === type ? [...before.modules] : [];
  for (const k of kinds)
    if (k !== type && k !== "site" && !title?.includes(labels[k]))
      modules = hide
        ? modules.filter((v) => v !== k)
        : [...new Set([...modules, k])];
  const spec = {
    type,
    modules,
    title:
      title ||
      (type === before?.type
        ? before.title
        : !kinds.length
          ? input
              .replace(
                /^(帮我|请|做|写|生成|创建|设计|开发|一个|一个关于|的)+/g,
                "",
              )
              .slice(0, 22) || types[type][0]
          : types[type][0]),
    color:
      color ||
      before?.color ||
      (type === "focus"
        ? "#b9a2ff"
        : type === "finance"
          ? "#187d66"
          : "#4366eb"),
    dark: dark ?? before?.dark ?? type === "focus",
    minutes: Math.min(minutes || before?.minutes || 25, 180),
    stats: /统计|进度/.test(input) ? !hide : (before?.stats ?? true),
  };
  if (previous && !before)
    throw Error(
      "当前版本包含自定义源码。请在代码区直接修改，或使用大模型继续生成。",
    );
  if (before && JSON.stringify(before) === JSON.stringify(spec))
    throw Error(
      "本地模式没有识别到改动。试试“改成绿色主题”“添加笔记”或“标题改为明日计划”。自由需求请切换到大模型。",
    );
  return spec;
}

export const systemPrompt = `You are Forma, a web app engineer. Build or revise the requested application. Respond ONLY with a full self-contained HTML document (doctype through </html>) containing a descriptive <title>, responsive polished CSS and functional inline JavaScript. Use Chinese unless asked otherwise. No markdown, remote resources, network calls, external links or forms. The iframe is sandboxed. For persistence use window.forma.load() (returns JSON data or null) and window.forma.save(data), never localStorage. Use textContent for untrusted input. Preserve existing features and data on revision. Do not include the host persistence bridge itself.`;
export function chatMessages(prompt, previous) {
  return [
    { role: "system", content: systemPrompt },
    ...(previous ? [{ role: "assistant", content: previous }] : []),
    { role: "user", content: prompt },
  ];
}
export async function generate(config, prompt, previous, signal) {
  const router = config.mode === "openrouter";
  if (config.mode === "codex" || (router && config.session)) {
    const res = await fetch(
      router ? "/api/openrouter/generate" : "/api/codex/generate",
      {
        method: "POST",
        redirect: "error",
        signal,
        headers: {
          "Content-Type": "application/json",
          "X-Forma-Session": config.session,
        },
        body: JSON.stringify({
          prompt,
          previous: previous?.html,
          model: router ? config.routerModel : undefined,
        }),
      },
    );
    const result = await res.json().catch(() => ({}));
    if (!res.ok || typeof result.html !== "string")
      throw Error(result.error || "本机服务不可用，请重新启动并刷新页面。");
    return parsePage(result.html, prompt);
  }
  if (router) {
    const raw = await requestOpenRouter(
      {
        key: config.routerKey,
        model: config.routerModel,
        chat: chatMessages(prompt, previous?.html),
      },
      signal,
    );
    return parsePage(raw, prompt);
  }
  const url = new URL(config.endpoint);
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw Error("仅支持 HTTPS 或本机地址");
  const res = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(config.key ? { Authorization: "Bearer " + config.key } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      messages: chatMessages(prompt, previous?.html),
    }),
  });
  if (!res.ok)
    throw Error(
      "模型服务返回 " + res.status + "，请检查地址、密钥和可用额度。",
    );
  const raw = (await res.json()).choices?.[0]?.message?.content || "";
  return parsePage(raw, prompt);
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
