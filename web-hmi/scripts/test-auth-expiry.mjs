// Unit + browser regression tests for expired / revoked auth sessions; never contacts real VPS.
import assert from "node:assert/strict";
import http from "node:http";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = process.argv[2] || "dist";

async function loadTs(relPath) {
  const typesSrc = await readFile(path.join(root, "src/types.ts"), "utf8");
  const typesJs = ts.transpileModule(typesSrc, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  const typesUrl = `data:text/javascript;base64,${Buffer.from(typesJs).toString("base64")}`;

  const source = await readFile(path.join(root, relPath), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  });
  const patched = outputText.replace(/from\s+["']\.\.\/types["']/g, `from "${typesUrl}"`);
  return import(`data:text/javascript;base64,${Buffer.from(patched).toString("base64")}`);
}

function makeJwt(payload) {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig-test`;
}

// 1. Unit tests for authSession.ts
const { parseJwtExpMs, isTokenExpired, getTokenRemainingMs } = await loadTs("src/utils/authSession.ts");
const baseNow = 1_800_000_000_000;
const validJwt = makeJwt({ sub: "u-1", name: "Admin Test", exp: Math.floor((baseNow + 60_000) / 1000) });
const expiredJwt = makeJwt({ sub: "u-1", exp: Math.floor((baseNow - 10_000) / 1000) });
const skewJwt = makeJwt({ sub: "u-1", exp: Math.floor((baseNow + 3_000) / 1000) });
const urlCharsJwt = makeJwt({ sub: "user>>?+/=_test", exp: Math.floor((baseNow + 120_000) / 1000) });

assert.equal(parseJwtExpMs("fixture-only"), null);
assert.equal(isTokenExpired("fixture-only", baseNow), false);
assert.equal(getTokenRemainingMs("fixture-only", baseNow), null);

assert.equal(isTokenExpired(validJwt, baseNow), false);
assert.ok((getTokenRemainingMs(validJwt, baseNow) ?? 0) > 50_000);
assert.equal(isTokenExpired(expiredJwt, baseNow), true);
assert.equal(getTokenRemainingMs(expiredJwt, baseNow), 0);
assert.equal(isTokenExpired(skewJwt, baseNow, 5_000), true);
assert.equal(isTokenExpired(urlCharsJwt, baseNow), false);
console.log("Unit tests for authSession.ts passed.");

// 2. Playwright browser regression tests
let meMode = "ok"; // "ok" | "401" | "503"
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  const json = (value, status = 200) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(value));
  };
  if (pathname === "/users/me") {
    if (meMode === "401") return json({ detail: "Không thể xác thực thông tin đăng nhập" }, 401);
    if (meMode === "503") return json({ detail: "Service unavailable" }, 503);
    return json({ id: "u-1", username: "admin", name: "Quản trị viên", role: "admin", created_at: "2026-01-01T00:00:00Z" });
  }
  if (pathname === "/devices") return json([{ id: "station_test", name: "Station Test", status: "online" }]);
  if (pathname.endsWith("/latest")) return json({ status: "online", telemetry: null });
  if (pathname === "/config") return json({ config: null });
  if (pathname === "/health") return json({ status: "healthy", mqtt_connected: true });
  if (pathname.startsWith("/assets/") || pathname === "/") {
    const target = path.resolve(root, dist, pathname === "/" ? "index.html" : pathname.slice(1));
    if (!target.startsWith(path.resolve(root, dist) + path.sep)) {
      res.statusCode = 403;
      return res.end();
    }
    try {
      res.setHeader("Content-Type", { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[path.extname(target)] || "application/octet-stream");
      return res.end(await readFile(target));
    } catch {
      res.statusCode = 404;
      return res.end();
    }
  }
  return json([]);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const cache = path.join(process.env.LOCALAPPDATA, "ms-playwright");
const links = path.join(cache, ".links");
const linked = await Promise.all((await readdir(links)).map((name) => readFile(path.join(links, name), "utf8")));
const { chromium } = await import(pathToFileURL(path.join(linked.find((p) => p.includes("playwright-core")).trim(), "index.mjs")));
const installed = (await readdir(cache))
  .filter((name) => /^chromium-\d+$/.test(name))
  .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
const browser = await chromium.launch({
  headless: true,
  executablePath: path.join(cache, installed[0], "chrome-win64/chrome.exe"),
});

try {
  // Case A: Expired JWT in localStorage on startup -> immediate logged-out Guest UI
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const oldToken = makeJwt({ sub: "u-1", exp: Math.floor((Date.now() - 60_000) / 1000) });
    await page.addInitScript(
      ({ origin, oldToken }) => {
        localStorage.setItem("TOMATO_UI_MODE", "live");
        localStorage.setItem("TOMATO_BACKEND_URL", origin);
        localStorage.setItem("TOMATO_DEVICE_ID", "station_test");
        localStorage.setItem("TOMATO_AUTH_SESSION", JSON.stringify({ token: oldToken, username: "admin", role: "admin" }));
      },
      { origin, oldToken }
    );
    await page.goto(origin);
    await page.getByRole("button", { name: /Đăng nhập.*Guest/i }).waitFor({ timeout: 10_000 });
    await page.waitForFunction(() => document.body.innerText.includes("Phiên đăng nhập đã hết hạn"));
    assert.equal(await page.evaluate(() => localStorage.getItem("TOMATO_AUTH_SESSION")), null);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // Case B: Valid JWT + 200 /users/me syncs name, then 401 on /users/me logs out immediately on focus
  {
    meMode = "ok";
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const longToken = makeJwt({ sub: "u-1", exp: Math.floor((Date.now() + 3600_000) / 1000) });
    await page.addInitScript(
      ({ origin, longToken }) => {
        localStorage.setItem("TOMATO_UI_MODE", "live");
        localStorage.setItem("TOMATO_BACKEND_URL", origin);
        localStorage.setItem("TOMATO_DEVICE_ID", "station_test");
        localStorage.setItem("TOMATO_AUTH_SESSION", JSON.stringify({ token: longToken, username: "admin", role: "admin" }));
      },
      { origin, longToken }
    );
    await page.goto(origin);
    await page.getByRole("button", { name: /Quản trị viên.*Admin/i }).waitFor({ timeout: 10_000 });
    meMode = "401";
    // Throttle window is 15s for non-forced focus checks; reload tests startup /users/me force=true returning 401 -> immediate logout!
    await page.reload();
    await page.getByRole("button", { name: /Đăng nhập.*Guest/i }).waitFor({ timeout: 10_000 });
    await page.waitForFunction(() => document.body.innerText.includes("Phiên đăng nhập đã hết hạn"));
    assert.equal(await page.evaluate(() => localStorage.getItem("TOMATO_AUTH_SESSION")), null);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // Case C: Token expiring in ~6.5s (skew=5s -> timer fires in ~1.5s) logs out automatically without user action
  {
    meMode = "ok";
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const soonToken = makeJwt({ sub: "u-1", exp: Math.ceil((Date.now() + 6_500) / 1000) });
    await page.addInitScript(
      ({ origin, soonToken }) => {
        localStorage.setItem("TOMATO_UI_MODE", "live");
        localStorage.setItem("TOMATO_BACKEND_URL", origin);
        localStorage.setItem("TOMATO_DEVICE_ID", "station_test");
        localStorage.setItem("TOMATO_AUTH_SESSION", JSON.stringify({ token: soonToken, username: "admin", role: "admin" }));
      },
      { origin, soonToken }
    );
    await page.goto(origin);
    await page.getByRole("button", { name: /Quản trị viên.*Admin/i }).waitFor({ timeout: 10_000 });
    await page.getByRole("button", { name: /Đăng nhập.*Guest/i }).waitFor({ timeout: 6_000 });
    await page.waitForFunction(() => document.body.innerText.includes("Phiên đăng nhập đã hết hạn"));
    assert.equal(await page.evaluate(() => localStorage.getItem("TOMATO_AUTH_SESSION")), null);
    assert.deepEqual(errors, []);
    await page.close();
  }

  // Case D: Temporary 503 from /users/me must NOT log out a valid session
  {
    meMode = "503";
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
    const longToken = makeJwt({ sub: "u-1", exp: Math.floor((Date.now() + 3600_000) / 1000) });
    await page.addInitScript(
      ({ origin, longToken }) => {
        localStorage.setItem("TOMATO_UI_MODE", "live");
        localStorage.setItem("TOMATO_BACKEND_URL", origin);
        localStorage.setItem("TOMATO_DEVICE_ID", "station_test");
        localStorage.setItem("TOMATO_AUTH_SESSION", JSON.stringify({ token: longToken, username: "admin", role: "admin" }));
      },
      { origin, longToken }
    );
    await page.goto(origin);
    await page.getByRole("button", { name: /admin.*Admin/i }).waitFor({ timeout: 10_000 });
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => localStorage.getItem("TOMATO_AUTH_SESSION")));
    assert.deepEqual(errors, []);
    await page.close();
  }

  console.log("Browser auth-expiry regression passed: expired startup, 401 revoke, auto-expiry timer, and 503 resilience.");
} finally {
  await browser.close();
  server.close();
}
