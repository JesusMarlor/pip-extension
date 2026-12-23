// Prueba de extremo a extremo sin dependencias, con perfil temporal y sin ventana.
// Uso: node test.mjs [ruta al ejecutable del navegador]
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const browserPath =
  process.argv[2] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// Video sintético: un canvas animado como fuente.
const video = (id, width, parent = "document.body") => `
  { const c = document.createElement("canvas"); const x = c.getContext("2d");
    setInterval(() => { x.fillStyle = "#" + Math.random().toString(16).slice(2, 8); x.fillRect(0, 0, 300, 150); }, 50);
    const v = document.createElement("video"); v.id = "${id}"; v.muted = true; v.width = ${width};
    v.disablePictureInPicture = true; v.srcObject = c.captureStream(); ${parent}.append(v); v.play();
    v.addEventListener("enterpictureinpicture", () => top.postMessage("${id}", "*"));
    v.addEventListener("leavepictureinpicture", () => top.postMessage("", "*")); }`;
const page = (script, html = "") =>
  `<!doctype html><body>${html}<script>window.pip = ""; onmessage = (e) => (window.pip = e.data);${script}</script>`;
const pages = {
  "/empty": () => page(""),
  "/two": () => page(video("small", 100) + video("large", 400)),
  "/shadow": () =>
    page(`const h = document.createElement("div"); document.body.append(h);
      const s = h.attachShadow({ mode: "closed" });` + video("shadow", 300, "s")),
  "/frame": () => page(video("framed", 300)),
  // localhost y 127.0.0.1 son orígenes distintos.
  "/iframe": (port) =>
    page("", `<iframe width=500 height=400 src="http://localhost:${port}/frame"></iframe>`),
};
const server = createServer((req, res) => {
  res.setHeader("content-type", "text/html");
  res.end(pages[req.url]?.(server.address().port) ?? "");
});
await new Promise((resolve) => server.listen(0, resolve));

const profile = mkdtempSync(join(tmpdir(), "pip-test-"));
const browser = spawn(
  browserPath,
  ["--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging",
    "--no-first-run", `--user-data-dir=${profile}`, "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);
const pending = new Map();
let buffer = "";
let lastId = 0;
browser.stdio[4].setEncoding("utf8").on("data", (chunk) => {
  const messages = (buffer + chunk).split("\0");
  buffer = messages.pop();
  for (const { id, result, error } of messages.map((m) => JSON.parse(m))) {
    pending.get(id)?.(error ? Promise.reject(new Error(error.message)) : result);
    pending.delete(id);
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve) => {
    pending.set(++lastId, resolve);
    browser.stdio[3].write(JSON.stringify({ id: lastId, method, params, sessionId }) + "\0");
  });
const evaluate = async (session, expression) => {
  const { result, exceptionDetails } = await send(
    "Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, session);
  assert(!exceptionDetails, JSON.stringify(exceptionDetails));
  return result.value;
};
const attach = async (targetId) =>
  (await send("Target.attachToTarget", { targetId, flatten: true })).sessionId;
const until = async (check, message) => {
  for (let i = 0; i < 50; i++) {
    const value = await check();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(message);
};
const timeout = setTimeout(() => {
  console.error("Tiempo agotado");
  browser.kill();
  process.exit(1);
}, 60_000);

try {
  const { id } = await send("Extensions.loadUnpacked", { path: import.meta.dirname });
  const worker = await until(async () => {
    const { targetInfos } = await send("Target.getTargets");
    return targetInfos.find((t) => t.type === "service_worker" && t.url.includes(id));
  }, "no arrancó el service worker");
  const background = await attach(worker.targetId);

  for (const [path, expected] of [
    ["/empty", ""], ["/two", "large"], ["/shadow", "shadow"], ["/iframe", "framed"],
  ]) {
    const url = `http://127.0.0.1:${server.address().port}${path}`;
    const { targetId } = await send("Target.createTarget", { url });
    const tab = await attach(targetId);
    await new Promise((resolve) => setTimeout(resolve, 1500));
    // Clic en el icono: es lo que aporta el gesto de usuario que exige el PiP.
    const { targetInfos } = await send("Target.getTargets", { filter: [{ type: "tab" }] });
    const tabTarget = targetInfos.find((t) => t.url === url);
    assert(tabTarget, `sin pestaña para ${path}`);
    const click = () =>
      send("Extensions.triggerAction", { id, targetId: tabTarget.targetId });
    const badge = () => evaluate(background, `(async () => {
      const tab = (await chrome.tabs.query({})).find((t) => t.url === "${url}");
      return await chrome.action.getBadgeText({ tabId: tab.id }) +
        await chrome.action.getTitle({ tabId: tab.id });
    })()`);
    await click();
    if (!expected) {
      await until(async () => /^!No se encontró/.test(await badge()), `${path}: sin aviso`);
    } else {
      await until(async () => (await evaluate(tab, "window.pip")) === expected, `${path}: no se abrió`)
        .catch(async (error) => { throw new Error(`${error.message} (${await badge()})`); });
      await click();
      await until(async () => (await evaluate(tab, "window.pip")) === "", `${path}: no se cerró`);
    }
    await send("Target.closeTarget", { targetId });
    console.log("ok", path);
  }
} finally {
  clearTimeout(timeout);
  const exited = new Promise((resolve) => browser.once("exit", resolve));
  browser.kill();
  await exited;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
