import mountain from "./mount.webp?inline";

export function documentFor(html, data, id, standalone = false) {
  const initial = JSON.stringify(data ?? null).replaceAll("<", "\\u003c");
  const key = JSON.stringify("forma-" + id);
  const bridge = standalone
    ? `let value=${initial};try{value=JSON.parse(localStorage.getItem(${key})||'null')??value}catch{}
 window.forma={load:()=>value,save(x){value=x;try{localStorage.setItem(${key},JSON.stringify(x))}catch{}}}`
    : `let value=${initial};window.forma={load:()=>value,save(x){value=x;parent.postMessage({kind:'store',value:x},'*')}}
 window.addEventListener('error',e=>parent.postMessage({kind:'runtime',message:e.message},'*'))`;
  const header = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; media-src data: blob:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; form-action 'none'; base-uri 'none'"><script>(()=>{${bridge}})()</script>`;
  const src = html.replaceAll("__MOUNTAIN__", mountain);
  return /^<!doctype html>/i.test(src)
    ? src.replace(/^<!doctype html>/i, () => "<!doctype html>" + header)
    : "<!doctype html>" + header + src;
}
export function download(html, id, name) {
  const url = URL.createObjectURL(
    new Blob([documentFor(html, null, id, true)], {
      type: "text/html;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name.replace(/[^\p{L}\p{N} ._-]/gu, "_") + ".html";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
