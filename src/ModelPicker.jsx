import React, { useEffect, useState, useRef } from "react";
import { Check, RefreshCw, Search, ShieldCheck } from "lucide-react";
import {
  defaultRouterModel,
  fetchModels,
  validRouterModel,
} from "./openrouter";

const meta = (name) =>
  document.querySelector('meta[name="forma-' + name + '"]')?.content;
const local = meta("session");
const serverModel = local && meta("openrouter");
export const modelLabel = (id) =>
  id === defaultRouterModel ? "免费自动路由" : id;
const storageKey = "forma-openrouter-model";
export function initialSettings() {
  const saved = localStorage.getItem(storageKey);
  return {
    model: validRouterModel(saved) ? saved : serverModel || defaultRouterModel,
    session: serverModel ? local : undefined,
    key: "",
  };
}
const fallback = { id: defaultRouterModel, name: "免费自动路由", free: true };
let cached;
async function load(signal, refresh) {
  if (!local) return fetchModels(signal);
  const res = await fetch(
    "/api/openrouter/models" + (refresh ? "?refresh=1" : ""),
    { signal, redirect: "error" },
  );
  if (!res.ok) throw Error();
  const { models } = await res.json();
  if (!models?.length) throw Error();
  return models;
}
const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
function priceLabel(item) {
  if (item.free) return "免费";
  if (item.input == null || item.output == null) return "按路由计费";
  return "$" + format.format(item.input) + " / $" + format.format(item.output);
}
export function ModelPicker({ config, setConfig, close }) {
  const [model, select] = useState(config.model);
  const [key, edit] = useState(config.key);
  const [query, search] = useState("");
  const [free, filter] = useState(false);
  const [rows, setRows] = useState(cached?.models || [fallback]);
  const [busy, setBusy] = useState(true);
  const [error, fail] = useState(false);
  const [refresh, reload] = useState(0);
  const list = useRef();
  useEffect(() => {
    const ctrl = new AbortController();
    const signal = AbortSignal.any([ctrl.signal, AbortSignal.timeout(18000)]);
    async function update() {
      setBusy(true);
      fail(false);
      try {
        const models =
          !refresh && cached?.until > Date.now()
            ? cached.models
            : await load(signal, !!refresh);
        if (ctrl.signal.aborted) return;
        cached = { models, until: Date.now() + 300000 };
        setRows(models);
      } catch {
        if (!ctrl.signal.aborted) fail(true);
      } finally {
        if (!ctrl.signal.aborted) setBusy(false);
      }
    }
    update();
    return () => ctrl.abort();
  }, [refresh]);
  useEffect(() => {
    list.current.scrollTop = 0;
  }, [query, free]);
  const words = query.toLowerCase().trim().split(/\s+/);
  const visible = rows.filter(
    (m) =>
      (!free || m.free) &&
      words.every((word) =>
        (
          m.name +
          " " +
          m.id +
          (m.id === defaultRouterModel ? " 免费自动路由" : "")
        )
          .toLowerCase()
          .includes(word),
      ),
  );
  const selected = rows.find((m) => m.id === model);
  const ready = !!(config.session || key) && !!selected;

  function save() {
    if (!ready) return;
    localStorage.setItem(storageKey, model);
    setConfig({ ...config, model, key: config.session ? "" : key });
    close();
  }
  return (
    <div className="model-picker">
      {config.session ? (
        <div className="key-state">
          <ShieldCheck />
          已使用本机服务端密钥
        </div>
      ) : (
        <div className="router-auth">
          <div className="row">
            <label htmlFor="router-key">OpenRouter API Key</label>
            <a
              href="https://openrouter.ai/settings/keys"
              target="_blank"
              rel="noopener noreferrer"
            >
              获取密钥 ↗
            </a>
          </div>
          <input
            id="router-key"
            type="password"
            autoComplete="off"
            placeholder="仅在当前页面使用，刷新后清空"
            value={key}
            onChange={(e) => edit(e.target.value.trim())}
          />
          {!local && (
            <div className="local-link">
              已有本机服务？
              <a
                href="http://127.0.0.1:4317/"
                target="_blank"
                rel="noopener noreferrer"
              >
                打开本机工作台 ↗
              </a>
            </div>
          )}
        </div>
      )}
      <div className="model-tools">
        <div className="model-search">
          <Search />
          <input
            type="search"
            aria-label="搜索模型"
            placeholder="搜索名称、厂商或模型 ID"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <button
          className="only-free"
          aria-pressed={free}
          onClick={() => filter(!free)}
        >
          仅免费
        </button>
        <button
          aria-label="刷新模型列表"
          title="刷新模型列表"
          disabled={busy}
          onClick={() => reload((x) => x + 1)}
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
      </div>
      <div className="model-caption row">
        <span role="status">
          {busy ? "正在获取模型…" : visible.length + " 个模型"}
        </span>
        <span>输入 / 输出 · 美元 / 百万 token</span>
      </div>
      {error && (
        <div className="catalog-error" role="alert">
          模型目录加载失败，已保留可用选项。
          <button onClick={() => reload((x) => x + 1)}>重新加载</button>
        </div>
      )}
      <div
        className="model-list"
        ref={list}
        role="group"
        aria-label="OpenRouter 模型"
      >
        {visible.map((m) => (
          <button
            key={m.id}
            type="button"
            className="model-item"
            title={m.id}
            aria-pressed={model === m.id}
            onClick={() => select(m.id)}
          >
            <span className="marker">{model === m.id && <Check />}</span>
            <span className="model-info">
              <b>{m.id === defaultRouterModel ? "免费自动路由" : m.name}</b>
              <small>{m.id}</small>
            </span>
            <span className="price">
              <b className={m.free ? "zero" : ""}>{priceLabel(m)}</b>
              {!!m.context && <small>{format.format(m.context)} 上下文</small>}
            </span>
          </button>
        ))}
        {!visible.length && !busy && (
          <p className="no-model">没有匹配的模型，请更换关键词或调整筛选。</p>
        )}
      </div>
      <div className="selection">
        已选 <b title={model}>{model}</b>
      </div>
      <div className="router-policy">
        {!selected && !busy
          ? "当前模型不在目录内，请重新选择。"
          : selected?.free
            ? "免费模型可能限流。"
            : "此模型可能产生费用，请核对价格。"}
        需求与上版源码会发给 OpenRouter 及其提供商，启动报错时自动修复一次。
      </div>
      <div className="actions">
        <button onClick={close}>取消</button>
        <button className="primary" disabled={!ready} onClick={save}>
          保存设置
        </button>
      </div>
    </div>
  );
}
