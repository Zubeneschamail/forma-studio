import runtime from "./runtime.js";
import { types } from "./agent.js";
const escape = (str) =>
  str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const css = `
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px Arial,"Microsoft YaHei",sans-serif;line-height:1.55}button,input,textarea{font:inherit;color:inherit}button{cursor:pointer;border:0;border-radius:12px;padding:10px 16px;background:var(--soft)}button:hover{filter:brightness(.92)}input,textarea{min-width:0;width:100%;border:1px solid #8793b339;background:transparent;border-radius:12px;padding:12px}button{white-space:nowrap}button.on,.primary{background:var(--accent);color:var(--contrast)}h1,h2,h3,p{margin:0}h1{font-size:clamp(26px,5vw,42px);letter-spacing:-1px;line-height:1.3}small{opacity:.7}header,.row,form,nav{display:flex;align-items:center;gap:12px}header,.between{justify-content:space-between}header{padding:24px 5%;font-weight:bold;letter-spacing:1px}nav{padding:10px;overflow:auto;background:var(--paper)}main{max-width:820px;margin:auto;padding:6vh 5% 60px}.card{background:var(--paper);border-radius:22px;padding:24px;box-shadow:0 10px 40px #10285309;margin-top:18px}.muted{opacity:.68;margin:8px 0 18px}.item{display:flex;align-items:center;gap:10px;border-bottom:1px solid #9097ad24;padding:13px 0}.item span{flex:1;overflow-wrap:anywhere;white-space:pre-line}.item button{padding:5px 10px}.done{text-decoration:line-through;opacity:.5}progress{width:100%;height:10px;accent-color:var(--accent)}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,175px),1fr));gap:14px}.grid .card{margin:0}.stack{display:grid;gap:12px}.cover{min-height:100vh;padding:4% 6%;background:linear-gradient(90deg,#07162288,#10233608),url(__MOUNTAIN__) center / cover;color:white;display:flex;flex-direction:column}.cover header{padding:0;font-size:20px}.cover h1{font-size:clamp(46px,8.4vw,110px);letter-spacing:-.055em;line-height:.99;margin:18px 0 30px;max-width:80%}.cover section{margin:auto 0;padding:60px 0}.cover button{border-radius:40px;background:white;color:#18232a}.cover footer{border-top:1px solid #ffffff66;padding-top:18px;letter-spacing:2px;font-size:12px}.finance{background:var(--accent);color:var(--contrast);position:relative;overflow:hidden;padding:30px}.finance b{display:block;font-size:clamp(32px,5vw,48px);letter-spacing:-2px}.finance svg{position:absolute;bottom:0;right:0;width:52%;height:84%;opacity:.85}.clock{min-height:100vh;text-align:center;position:relative;isolation:isolate;background:radial-gradient(ellipse at 50% 95%,color-mix(in srgb,var(--accent) 46%,transparent),transparent 63%);overflow:hidden}.clock:before,.clock:after{content:'';position:absolute;inset:62% -30% -50%;background:repeating-radial-gradient(ellipse,#0000 0 6px,#ac9bff60 7px,transparent 8px);transform:rotate(-12deg);z-index:-1}.clock:after{transform:rotate(15deg);inset:68% -40% -66%}.clock section{padding:7vh 4% 50px}.clock h1{font-size:clamp(72px,15vw,148px);letter-spacing:-.07em;font-weight:400;line-height:1.2;font-variant-numeric:tabular-nums}.clock button{border-radius:50px}.clock .primary{min-width:140px}.clock .row{justify-content:center}.art{aspect-ratio:1.4;border-radius:14px;background:radial-gradient(circle at 62% 40%,#fff6 0 15%,transparent 16%),linear-gradient(135deg,var(--accent),#e9baff 55%,#f7d39a)}.calc{max-width:440px}.keys{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.keys button{font-size:23px;padding:16px}.keys button:nth-child(4n){color:var(--accent)}#answer{text-align:right;font-size:46px;overflow:auto;padding:12px 0}.tag{font-size:12px;letter-spacing:3px;font-weight:bold}
@media(max-width:540px){.card{padding:16px}.finance svg{opacity:.28}.cover header small{display:none}form{flex-wrap:wrap}form input{flex:1 1 130px}.row{gap:7px}.clock section{padding-top:16vh}}
`;
export function compile(spec, source = runtime.toString()) {
  const { title, dark, color } = spec;
  const light = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const names = Object.fromEntries(
    Object.entries(types).map(([k, v]) => [k, v[0]]),
  );
  const params = JSON.stringify(spec).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>:root{--bg:${dark ? "#101124" : "#f4f6fa"};--paper:${dark ? "#20213a" : "white"};--ink:${dark ? "#fff" : "#182139"};--soft:${dark ? "#ffffff19" : "#eaeef5"};--accent:${color};--contrast:${light[0] * 0.3 + light[1] * 0.59 + light[2] * 0.11 > 155 ? "#141530" : "#fff"}}
${[spec.type, ...spec.modules].includes("travel") ? css : css.replace("__MOUNTAIN__", "")}</style></head>
<body><nav></nav><div id="app"></div>
<script>(${source})(${params},${JSON.stringify(names)})</script></body></html>`;
}
