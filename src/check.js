import { documentFor } from "./frame";
// Use a fresh opaque origin, no project data and no persistence for the probe.
export function check(html, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const frame = document.createElement("iframe");
    frame.hidden = true;
    frame.sandbox = "allow-scripts allow-forms";
    const timeout = setTimeout(() => finish("预览未能正常启动"), 4500);
    let settle;
    function finish(reason) {
      clearTimeout(timeout);
      clearTimeout(settle);
      window.removeEventListener("message", receive);
      signal.removeEventListener("abort", cancel);
      frame.remove();
      if (signal.aborted) reject(signal.reason);
      else resolve(reason);
    }
    function cancel() {
      finish();
    }
    function receive(event) {
      if (
        event.source === frame.contentWindow &&
        event.data?.kind === "runtime"
      )
        finish(String(event.data.message).slice(0, 240));
    }
    signal.addEventListener("abort", cancel);
    window.addEventListener("message", receive);
    frame.onload = () => {
      settle = setTimeout(() => finish(null), 250);
    };
    frame.srcdoc = documentFor(html, null, "check");
    document.body.append(frame);
  });
}
