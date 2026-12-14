// AirviaTech · run from the repo root after npm run build, using Node 24 and local Chrome.
// node scripts/avt-menu-test.mjs [--shots] [--allow-clock]
// This is a menu regression test. It skips the welcome animation and uses desktop pointer input.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

const flags = new Set(process.argv.slice(2));
const chromePath = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const nextPath = resolve("node_modules/next/dist/bin/next");
const clock = "THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.";
const children = new Set();
const diagnostics = new Map();
let profile, shots, browser, server, sessionId, base, port, abort, nextLog = "";
const toggle = 'button[aria-controls="mobile-menu"]';
const submenu = '#mobile-menu button[aria-expanded]';
const link = '#mobile-menu nav > ul > li:last-child a';
const passed = { en: 0, tr: 0 };
let stage = "startup";

function verify(value, label) {
  if (!value) throw new Error(label);
}
function start(exe, args, stdio) {
  const child = spawn(exe, args, { stdio });
  children.add(child);
  child.once("error", error => { abort = error; children.delete(child); });
  child.once("exit", (code, sig) => {
    children.delete(child);
    if (!abort) abort = new Error(`${exe === chromePath ? "Chrome" : "Next"} exited (${sig ?? code})`);
  });
  return child;
}
async function until(probe, label, timeout = 6000) {
  const end = Date.now() + timeout;
  do {
    if (abort) throw abort;
    const value = await probe();
    if (value) return value;
    await wait(80);
  } while (Date.now() < end);
  throw new Error("Timeout: " + label);
}

async function startSite() {
  const probe = createServer();
  await new Promise((ok, fail) => probe.once("error", fail).listen(0, "127.0.0.1", ok));
  port = probe.address().port;
  await new Promise(ok => probe.close(ok));
  base = "http://127.0.0.1:" + port;
  server = start(process.execPath, [nextPath, "start", "-H", "127.0.0.1", "-p", String(port)], ["ignore","pipe","pipe"]);
  const record = chunk => { nextLog = (nextLog + chunk).slice(-2500); };
  server.stdout.on("data", record);
  server.stderr.on("data", record);
  await until(async () => {
    try {
      const r = await fetch(base + "/en", { redirect: "manual", signal: AbortSignal.timeout(2000) });
      await r.body?.cancel();
      return r.status === 200 && children.has(server);
    } catch { return false; }
  }, "local production server", 25000);
}

// Use private pipes to a fresh test browser. No debugging port or personal profile.
let id = 0, wire = "";
const pending = new Map();
function call(method, params = {}, session = sessionId) {
  if (abort) return Promise.reject(abort);
  const key = ++id;
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => { pending.delete(key); fail(new Error("Timeout: " + method)); }, 10000);
    pending.set(key, data => {
      clearTimeout(timer);
      if (data.error) fail(new Error(method + ": " + data.error.message));
      else ok(data.result);
    });
    browser.stdio[3].write(JSON.stringify({id:key, method, params, sessionId:session}) + "\0");
  });
}
function receive(message) {
  const {id:key, method, params:p} = message;
  if (pending.has(key)) {
    pending.get(key)(message);
    pending.delete(key);
    return;
  }
  if (message.sessionId !== sessionId || !sessionId) return;
  const note = (type, text) => {
    const label = type + " " + text.trim();
    diagnostics.set(label, (diagnostics.get(label) ?? 0) + 1);
  };
  if (method === "Runtime.exceptionThrown") note("EXCEPTION", p.exceptionDetails.exception?.description || p.exceptionDetails.text);
  if (method === "Runtime.consoleAPICalled" && ["warning","error","assert"].includes(p.type)) {
    note(p.type.toUpperCase(), p.args.map(a => a.value ?? a.description ?? "").join(" "));
  }
}
function disconnect(reason) {
  abort ||= new Error(reason);
  for (const done of pending.values()) done({error:{message:reason}});
  pending.clear();
}
async function startBrowser() {
  profile = mkdtempSync(join(tmpdir(), "avt-profile-"));
  browser = start(chromePath, ["--headless", "--remote-debugging-pipe", "--user-data-dir=" + profile,
    "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-sync", "about:blank"],
    ["ignore","ignore","ignore","pipe","pipe"]);
  browser.stdio[3].on("error", () => disconnect("Chrome input closed"));
  browser.stdio[4].on("error", () => disconnect("Chrome output closed"));
  browser.stdio[4].on("close", () => disconnect("Chrome closed"));
  browser.stdio[4].setEncoding("utf8").on("data", data => {
    wire += data;
    let cut;
    while ((cut = wire.indexOf("\0")) !== -1) {
      const part = wire.slice(0, cut);
      wire = wire.slice(cut + 1);
      if (part) receive(JSON.parse(part));
    }
  });
  const {targetId} = await call("Target.createTarget", {url:"about:blank"});
  ({sessionId} = await call("Target.attachToTarget", {targetId, flatten:true}));
  await call("Page.enable");
  await call("Runtime.enable");
  await call("Emulation.setEmulatedMedia", {features:[{name:"prefers-reduced-motion",value:"no-preference"}]});
  await call("Page.addScriptToEvaluateOnNewDocument", {source:"try{sessionStorage.setItem('airviatech:intro','1')}catch{}"});
}
async function evaluate(expression) {
  const r = await call("Runtime.evaluate", {expression, returnByValue:true, awaitPromise:true});
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " in browser");
  return r.result.value;
}
async function size(width) {
  await call("Emulation.setDeviceMetricsOverride", {width,height:844,deviceScaleFactor:1,mobile:false});
  await until(() => evaluate("innerWidth === " + width), "viewport " + width);
  await wait(120);
}
async function click(selector) {
  const point = await until(() => evaluate(`(() => {
    const e=document.querySelector(${JSON.stringify(selector)});
    if(!e) return false;
    const b=e.getBoundingClientRect(), x=b.left+b.width/2, y=b.top+b.height/2;
    if(!b.width || !b.height || !e.contains(document.elementFromPoint(x,y))) return false;
    return {x,y};
  })()`), "clickable " + selector);
  for (const type of ["mousePressed","mouseReleased"]) {
    await call("Input.dispatchMouseEvent",{type, ...point,button:"left",clickCount:1});
  }
}
async function state(open, sub = false, width) {
  const expected = JSON.stringify({open,sub,width});
  await until(() => evaluate(`(() => {
    const want=${expected}, root=document.documentElement, menu=document.getElementById('mobile-menu');
    const button=document.querySelector('button[aria-controls="mobile-menu"]');
    if (!button || !menu || !window.__lenis) return false;
    const css=getComputedStyle(menu), desktop=innerWidth>=1024;
    return (!want.width || innerWidth===want.width) &&
      button.getAttribute('aria-expanded')===String(want.open) &&
      (css.display==='none')===desktop &&
      (desktop || (css.visibility==='visible')===want.open) &&
      (getComputedStyle(root).overflowY==='hidden')===want.open &&
      root.classList.contains('lenis-stopped')===want.open &&
      window.__lenis.isStopped===want.open &&
      menu.querySelectorAll('button[aria-expanded="true"]').length===Number(want.sub);
  })()`), "menu " + expected);
}
async function listeners() {
  const {result:{objectId}} = await call("Runtime.evaluate", {expression:"window"});
  try {
    const result = await call("DOMDebugger.getEventListeners",{objectId});
    return result.listeners.filter(l => l.type === "keydown").length;
  } finally { await call("Runtime.releaseObject",{objectId}); }
}
async function wheel(width) {
  await evaluate("window.__lenis.scrollTo(0,{immediate:true})");
  await until(() => evaluate("scrollY < 3"), "scroll reset");
  await call("Input.dispatchMouseEvent",{type:"mouseWheel",x:Math.floor(width/2),y:400,deltaX:0,deltaY:350});
  await until(() => evaluate("scrollY > 100"), "wheel scroll");
  await wait(350);
  await evaluate("window.__lenis.scrollTo(0,{immediate:true})");
  await until(() => evaluate("scrollY < 3"), "return to top");
  await wait(600);
}
async function screenshot(name) {
  shots ||= mkdtempSync(join(tmpdir(), "avt-shots-"));
  const {data} = await call("Page.captureScreenshot",{format:"png"});
  writeFileSync(join(shots,name+".png"), Buffer.from(data,"base64"));
}
async function run(loc) {
  const step = name => {stage = loc + " / " + name;};
  const pass = () => {passed[loc]++;};
  const open = async () => {await click(toggle); await state(true);};
  const expand = async () => {await open(); await click(submenu); await state(true,true);};
  step("load");
  await size(390);
  await call("Page.navigate",{url:base+"/"+loc});
  await until(() => evaluate(`location.origin===${JSON.stringify(base)} && location.pathname==='/${loc}' &&
    document.documentElement?.lang==='${loc}' && document.readyState==='complete' && !!window.__lenis`), "ready", 20000);
  await state(false,false,390); pass();
  const before = await listeners();
  step("submenu"); await expand(); pass();
  if (flags.has("--shots")) {await wait(1550);await screenshot(loc+"-390-open");}
  step("desktop"); await size(1280); await state(false,false,1280); pass();
  step("desktop wheel"); await wheel(1280); pass();
  step("mobile return"); await size(390); await state(false,false,390); pass();
  step("mobile wheel"); await wheel(390); pass();
  if (flags.has("--shots")) await screenshot(loc+"-390-after");
  step("below lg"); await size(1023); await open(); await size(1000); await size(1023); await state(true,false,1023); pass();
  step("at lg"); await size(1024); await state(false,false,1024); pass();
  step("below lg again"); await size(1023); await state(false,false,1023); pass();
  step("Escape"); await expand();
  for(const type of ["keyDown","keyUp"]) await call("Input.dispatchKeyEvent",{type,key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await state(false); pass();
  step("close button"); await open(); await click(toggle); await state(false); pass();
  await size(390);
  for(const reopen of [false,true]) {
    for(let i=0;i<5;i++) {
      step("resize "+(reopen?"reopen ":"")+ (i+1));
      if(i===0 || reopen) await open();
      await size(1280); await state(false,false,1280);
      await size(390); await state(false,false,390);
    }
    pass();
  }
  step("keydown listeners"); verify((await listeners())===before,"keydown listener count changed"); pass();
  step("menu link"); await open(); await wait(1500); await click(link); await wait(1000);
  await state(false); verify(await evaluate(`location.origin===${JSON.stringify(base)} && location.pathname.split('/')[1]==='${loc}'`), "unexpected locale"); pass();
  console.log(`${loc.toUpperCase()} ${passed[loc]}/15 | menu link → ${await evaluate("location.pathname")}`);
}

function reportConsole() {
  let bad = false;
  for(const [entry,n] of diagnostics) {
    const allowed=flags.has("--allow-clock") && entry==="WARNING "+clock;
    if(!allowed) bad=true;
    console.log((allowed?"WARN":"FAIL")+" x"+n+" "+entry.split("\n")[0].slice(0,180));
  }
  return !bad;
}
async function stop(child) {
  if(!child || !children.has(child)) return;
  const done=new Promise(ok=>child.once("exit",ok));
  child.kill("SIGTERM");
  const kill=setTimeout(()=>{if(children.has(child)) child.kill("SIGKILL");},2500);
  await done;
  clearTimeout(kill);
}
for (const signal of ["SIGINT","SIGTERM"]) process.once(signal,()=>disconnect(signal));
let success=false;
try {
  verify([...flags].every(x=>["--allow-clock","--shots"].includes(x)), "Options: --shots --allow-clock");
  verify(existsSync(nextPath) && existsSync(".next/BUILD_ID"), "Run npm run build from AirviaTech root first");
  verify(existsSync(chromePath), "Google Chrome not found. Set CHROME_BIN to its executable.");
  await startSite();
  stage="browser startup";
  await startBrowser();
  for (const loc of ["en","tr"]) await run(loc);
  verify(!abort,"browser or server stopped unexpectedly");
  success=true;
} catch (e) {
  console.error("FAIL "+stage+" | "+e.message);
  if (stage==="startup" && nextLog) console.error(nextLog.trim().split("\n").slice(-3).join("\n").slice(0,300));
  if (sessionId && !abort && flags.has("--shots")) await screenshot("failure").catch(()=>{});
} finally {
  await Promise.all([stop(browser),stop(server)]);
  if (profile) rmSync(profile,{recursive:true,force:true,maxRetries:4});
  const clean=reportConsole();
  if(shots) console.log("Screenshots: "+shots);
  const ok=success && clean && passed.en===15 && passed.tr===15;
  console.log((ok?"PASS":"FAIL")+" | menu "+(passed.en+passed.tr)+"/30 | console "+(clean?(diagnostics.size?"known warning":"clean"):"failed"));
  process.exitCode=ok?0:1;
}
