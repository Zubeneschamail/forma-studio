// This function is serialized into the exported app. Keep it independent of the host.
export default function runtime(spec, names) {
  const $ = (s) => document.querySelector(s);
  const root = $("#app"),
    state = window.forma.load() || {};
  const save = () => window.forma.save(state);
  const esc = (value) =>
    String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  let type = spec.type,
    filter = 0,
    interval,
    clockState,
    rememberClock;
  const today = new Date().toLocaleDateString("zh-CN");
  const modules = [type, ...spec.modules];
  if (modules.length > 1) {
    $("nav").innerHTML = modules
      .map((k, i) => `<button data-tab="${i}">${names[k]}</button>`)
      .join("");
    $("nav").onclick = (e) => {
      if (!e.target.dataset.tab) return;
      if (type === "focus") clockState = rememberClock?.();
      type = modules[+e.target.dataset.tab];
      filter = 0;
      render();
    };
  } else $("nav").remove();
  function render() {
    clearInterval(interval);
    document
      .querySelectorAll("nav button")
      .forEach((b, i) => (b.className = type === modules[i] ? "on" : ""));
    const title = esc(type === spec.type ? spec.title : names[type]);
    const list = (state[type] ??= []);
    const set = (body) =>
      (root.innerHTML = `<main><h1>${title}</h1>${body}</main>`);
    const remove = () =>
      document.querySelectorAll("[data-remove]").forEach(
        (b) =>
          (b.onclick = () => {
            list.splice(+b.dataset.remove, 1);
            save();
            render();
          }),
      );
    const del = (i) =>
      `<button aria-label="删除" data-remove="${i}">×</button>`;
    if (type === "travel") {
      root.innerHTML = `<div class="cover"><header><b>△ &nbsp; ALPINE</b><small>EXPLORE　 /　 COLLECTION</small><span>♡　${list.length}</span></header><section><div class="tag">01　/　THE DOLOMITES</div><h1>${title === "山野旅行" ? "Beyond<br>the Peaks" : title}</h1><button id="explore">探索路线　↗</button></section><footer>46°31′ N　 12°03′ E　　 ·　　 ITALY</footer></div><main><h2>徒步路线</h2>${["云杉森林环线 · 4 km", "湖畔观景台 · 7 km", "北峰日出径 · 12 km"].map((x, i) => `<div class="card row between">${x}<button class="${list.includes(i) ? "on" : ""}" data-star="${i}">${list.includes(i) ? "已收藏" : "收藏"}</button></div>`).join("")}</main>`;
      $("#explore").onclick = () =>
        $("main").scrollIntoView({ behavior: "smooth" });
      document.querySelectorAll("[data-star]").forEach(
        (b) =>
          (b.onclick = () => {
            let i = +b.dataset.star;
            list.includes(i) ? list.splice(list.indexOf(i), 1) : list.push(i);
            save();
            render();
          }),
      );
      return;
    }
    if (type === "focus") {
      let rest = false,
        total = spec.minutes * 60,
        left = total,
        end = 0;
      root.innerHTML = `<div class="clock"><header><span>◉　${title}</span><small>FOCUS　 /　 01</small></header><section><div class="row"><button id="work" class="on">专注</button><button id="rest">休息</button></div><h1></h1><p class="muted">已完成 ${list.length} 次专注</p><div class="row"><button id="go" class="primary">开始专注</button><button id="reset">重置</button></div></section></div>`;
      rememberClock = () => ({ rest, left, end });
      const display = () => {
        $("h1").textContent =
          String(Math.floor(left / 60)).padStart(2, "0") +
          ":" +
          String(left % 60).padStart(2, "0");
        $("#go").textContent = end
          ? "暂停"
          : left === 0
            ? "再来一次"
            : left < total
              ? "继续"
              : rest
                ? "开始休息"
                : "开始专注";
      };
      const reset = (r) => {
        clearInterval(interval);
        rest = r;
        total = left = (rest ? 5 : spec.minutes) * 60;
        end = 0;
        $("#work").className = rest ? "" : "on";
        $("#rest").className = rest ? "on" : "";
        display();
      };
      $("#work").onclick = () => reset(false);
      $("#rest").onclick = () => reset(true);
      $("#reset").onclick = () => reset(rest);
      $("#go").onclick = () => {
        if (end) {
          clearInterval(interval);
          end = 0;
        } else {
          end = Date.now() + (left || total) * 1000;
          left = left || total;
          interval = setInterval(() => {
            left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            if (!left) {
              clearInterval(interval);
              end = 0;
              if (!rest) {
                list.push(Date.now());
                save();
              }
              $(".muted").textContent =
                "计时结束 · 已完成 " + list.length + " 次专注";
            }
            display();
          }, 200);
        }
        display();
      };
      display();
      return;
    }
    if (type === "finance") {
      if (!state.seeded) {
        list.push(
          ["设计项目", 12800],
          ["通勤", -32],
          ["咖啡", -28],
          ["房租", -3500],
        );
        state.seeded = true;
        save();
      }
      const sum = (arr) =>
        arr.reduce((n, x) => n + Math.round(x[1] * 100), 0) / 100;
      const money = (n) =>
        "¥ " +
        n.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      const values = list.map((_, i) => sum(list.slice(0, i + 1)));
      const lo = Math.min(0, ...values),
        hi = Math.max(1, ...values);
      const path = [0, ...values]
        .map(
          (n, i) =>
            (i ? "L" : "M") +
            (i * 320) / Math.max(list.length, 1) +
            "," +
            (140 - (120 * (n - lo)) / (hi - lo)),
        )
        .join(" ");
      set(
        `<div class="card finance">账户余额<b>${money(sum(list))}</b><small>共 ${list.length} 笔流水</small><svg viewBox="0 0 320 150" preserveAspectRatio="none"><path d="${path} L320 150 H0Z" fill="white" opacity=".12"/><path d="${path}" fill="none" stroke="white" stroke-width="3"/></svg></div>${spec.stats ? `<div class="grid" style="margin-top:14px"><div class="card">总收入<h2>${money(sum(list.filter((x) => x[1] > 0)))}</h2></div><div class="card">总支出<h2>${money(-sum(list.filter((x) => x[1] < 0)))}</h2></div></div>` : ""}<div class="card"><form><input placeholder="项目名称" required maxlength="60"><input type="number" step=".01" required min="-999999999" max="999999999" placeholder="金额，支出填负数"><button class="primary">记一笔</button></form>${list
          .map(
            ([x, n], i) =>
              `<div class="item"><span>${esc(x)}</span><b>${money(n)}</b>${del(i)}</div>`,
          )
          .reverse()
          .join("")}</div>`,
      );
      $("form").onsubmit = (e) => {
        e.preventDefault();
        let [a, b] = e.target.elements;
        if (!a.value.trim() || !+b.value) return;
        list.push([a.value, +b.value]);
        save();
        render();
      };
      remove();
      return;
    }
    if (type === "calc") {
      set(
        `<div class="card calc"><div id="answer">0</div><div class="keys">${"C ± % ÷ 7 8 9 × 4 5 6 − 1 2 3 + 0 . ⌫ ="
          .split(" ")
          .map((k) => `<button>${k}</button>`)
          .join("")}</div></div>`,
      );
      let value = "0",
        a = 0,
        op = "",
        fresh = true;
      $(".keys").onclick = (e) => {
        if (e.target.tagName !== "BUTTON") return;
        const k = e.target.textContent;
        if (k === "C") {
          a = 0;
          op = "";
          value = "0";
          fresh = true;
        } else if (k === "⌫") value = value.slice(0, -1) || "0";
        else if (k === "±") value = String(-Number(value));
        else if (k === "%") value = String(+value / 100);
        else if ("÷×−+=".includes(k)) {
          let b = +value;
          if (op && !fresh)
            value = String(
              +{ "÷": a / b, "×": a * b, "−": a - b, "+": a + b }[
                op
              ].toPrecision(12),
            );
          a = +value;
          fresh = true;
          op = k === "=" ? "" : k;
        } else {
          if (fresh) value = "0";
          fresh = false;
          if (k === "." && !value.includes(".")) value += ".";
          else if (k !== ".") value = value === "0" ? k : value + k;
        }
        $("#answer").textContent = isFinite(+value) ? value : "错误，请按 C";
      };
      return;
    }
    if (type === "shop" || type === "site") {
      const shop = type === "shop",
        items = shop
          ? ["晨曦手冲", "山谷拼配", "晚风冷萃"]
          : ["光影之间", "山与海", "明日之城"];
      set(
        `<p class="muted">${shop ? "每日鲜烘 · 精品咖啡" : "SELECTED WORKS　 /　 2026"}</p><div class="grid">${items.map((v, i) => `<div class="card stack"><div class="art" style="filter:hue-rotate(${i * 80}deg)"></div><h3>${v}</h3><button class="primary" data-add="${i}">${shop ? "¥ " + (28 + i * 6) + " · 加入购物车" : "查看项目 ↗"}</button></div>`).join("")}</div><div class="card" id="info">${shop ? "购物车 · ¥ " + list.reduce((n, i) => n + 28 + i * 6, 0) + list.map((x, i) => `<div class="item"><span>${items[x]}</span>${del(i)}</div>`).join("") : "选择一件作品查看设计说明"}</div>`,
      );
      document.querySelectorAll("[data-add]").forEach(
        (b) =>
          (b.onclick = () => {
            const i = +b.dataset.add;
            if (shop) {
              list.push(i);
              save();
              render();
            } else {
              $("#info").textContent =
                items[i] +
                " · " +
                [
                  "用透明材质研究光线折射，制作一组自然光海报。",
                  "从海岸线提取渐变色，设计户外品牌视觉系统。",
                  "将城市天际线转化为参数化图形。",
                ][i];
              $("#info").scrollIntoView();
            }
          }),
      );
      remove();
      return;
    }
    const notes = type === "notes",
      habit = type === "habit",
      done = (x) => (habit ? x.day === today : x.done);
    const count = list.filter(done).length;
    set(
      `<p class="muted">${today}　 ·　 ${notes ? list.length + " 篇笔记" : count + " / " + list.length + " 已完成"}</p>${!notes && spec.stats ? `<progress max="${list.length || 1}" value="${count}"></progress>` : ""}<div class="card stack"><form>${notes ? '<textarea required placeholder="写下你的想法…" maxlength="2000"></textarea>' : '<input required maxlength="120" placeholder="添加' + (habit ? "习惯" : "任务") + '…">'}<button class="primary">${notes ? "保存" : "添加"}</button></form>${notes ? '<input id="search" placeholder="搜索笔记">' : `<div class="row">${["全部", "未完成", "已完成"].map((x, i) => `<button class="${filter === i ? "on" : ""}" data-filter="${i}">${x}</button>`).join("")}</div>`}<div id="items"></div></div>`,
    );
    function show(term = "") {
      $("#items").innerHTML =
        list
          .map((x, i) =>
            !x.text.toLowerCase().includes(term.toLowerCase()) ||
            (filter && Boolean(done(x)) !== (filter === 2))
              ? ""
              : `<div class="item">${notes ? "" : `<button aria-label="切换完成" class="${done(x) ? "on" : ""}" data-i="${i}">${done(x) ? "✓" : habit ? "打卡" : "○"}</button>`}<span class="${done(x) ? "done" : ""}">${esc(x.text)}</span>${del(i)}</div>`,
          )
          .join("") || '<p class="muted">这里还是空的</p>';
      document.querySelectorAll("[data-i]").forEach(
        (b) =>
          (b.onclick = () => {
            let x = list[b.dataset.i];
            if (habit) x.day = done(x) ? "" : today;
            else x.done = !x.done;
            save();
            render();
          }),
      );
      remove();
    }
    $("form").onsubmit = (e) => {
      e.preventDefault();
      const text = e.target.elements[0].value.trim();
      if (!text) return;
      list.unshift({ text });
      filter = 0;
      save();
      render();
    };
    document.querySelectorAll("[data-filter]").forEach(
      (b) =>
        (b.onclick = () => {
          filter = +b.dataset.filter;
          render();
        }),
    );
    if (notes) $("#search").oninput = (e) => show(e.target.value);
    show();
  }
  render();
}
