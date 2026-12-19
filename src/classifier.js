// A small domain classifier for requests without an explicit module name.
// Fit an IDF-weighted nearest-centroid model from short intent examples.
const examples = {
  finance: [
    "每天花了多少钱",
    "记录每一笔花销",
    "统计每个月的收支",
    "管理家庭资产和余额",
    "记录买菜和通勤费用",
    "帮我把每天花的钱记下来",
    "track spending and income",
  ],
  focus: [
    "工作25分钟休息5分钟",
    "学习一段时间提醒我休息",
    "高效工作定时休息",
    "倒数25分钟",
    "提高学习效率保持注意力",
    "focus for 25 minutes",
  ],
  habit: [
    "坚持每天运动",
    "每天签到",
    "连续记录每天阅读",
    "每天提醒我跑步",
    "养成早睡早起的好习惯",
    "每天记录锻炼完成情况",
    "daily streak",
  ],
  tasks: [
    "安排明天要做的事",
    "管理工作事项",
    "记录今天要完成的事情",
    "规划日程和计划",
    "完成后打勾",
    "列出购物列表",
    "每天要做什么",
    "things to do checklist",
  ],
  notes: [
    "随手记录灵感",
    "记录每天的心情",
    "写下生活中的想法",
    "写随笔",
    "保存和搜索文字",
    "记录读书心得",
    "保存文章和灵感",
    "write down ideas",
  ],
  calc: [
    "加减乘除",
    "算一下数学题",
    "四则运算",
    "简单的数字计算工具",
    "basic arithmetic",
  ],
  travel: [
    "想去爬山",
    "去哪里玩",
    "探索自然风景",
    "登山攻略",
    "收藏值得去的景点",
    "周末出游",
    "explore mountains",
  ],
  shop: [
    "售卖产品",
    "在线购买",
    "把东西加入购物车",
    "卖手冲饮品",
    "点一杯拿铁",
    "网上买东西",
    "sell coffee online",
  ],
  site: [
    "自我介绍",
    "展示项目经历",
    "设计师简历",
    "艺术家画廊",
    "摄影集",
    "个人品牌",
    "my creative work",
  ],
};
function features(text) {
  const result = new Set();
  for (const part of text.toLowerCase().match(/[a-z]+|[\u4e00-\u9fff0-9]+/g) ||
    []) {
    if (/^[a-z]/.test(part)) result.add(part);
    else
      for (let i = 0; i < part.length - 1; i++)
        result.add(part.slice(i, i + 2));
  }
  return result;
}
const docs = Object.entries(examples).map(([intent, lines]) => [
  intent,
  new Set(lines.flatMap((line) => [...features(line)])),
]);
const weights = new Map();
for (const [, terms] of docs)
  for (const t of terms) weights.set(t, (weights.get(t) || 0) + 1);
const norm = (t) => Math.log((docs.length + 1) / (weights.get(t) || 1)) ** 2;
const length = (terms) =>
  Math.sqrt([...terms].reduce((s, t) => s + norm(t), 0));
export function classify(text) {
  const query = features(text);
  let best,
    score = 0.07;
  for (const [intent, terms] of docs) {
    const overlap = [...query].filter((t) => terms.has(t));
    if (overlap.length < 2 && query.size > 1) continue;
    const similarity =
      overlap.reduce((s, t) => s + norm(t), 0) /
      (length(query) * length(terms));
    if (similarity > score) {
      score = similarity;
      best = intent;
    }
  }
  return best;
}
