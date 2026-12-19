import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { normalizeEndpointUrl, redactToken, resolveOrivionConfig } from "../src/config.mjs";
import { runDoctor } from "../src/doctor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "..", "bin", "orivion-mcp.mjs");

function startMockOrivionServer({ token, requireOriginAbsent = true }) {
  const sessions = new Map();
  let currentToken = token;
  let deleteCount = 0;
  let lastInitProtocol = null;
  let seenNotifications = [];

  const server = http.createServer((req, res) => {
    if (requireOriginAbsent && req.headers.origin !== undefined) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32003, message: "Origin forbidden" } }));
      return;
    }

    if (req.url !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32004, message: "Not found" } }));
      return;
    }

    if (req.headers.authorization !== `Bearer ${currentToken}`) {
      res.writeHead(401, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Unauthorized" } }));
      return;
    }

    if (req.method === "DELETE") {
      const sid = req.headers["mcp-session-id"];
      if (sid && sessions.delete(sid)) {
        deleteCount += 1;
      }
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.method !== "POST") {
      res.writeHead(405, { Allow: "POST, DELETE", "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Method not allowed" } }));
      return;
    }

    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const msg = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const hasId = Object.prototype.hasOwnProperty.call(msg, "id");

      if (!hasId) {
        seenNotifications.push(msg.method);
        res.writeHead(202);
        res.end();
        return;
      }

      if (msg.method === "initialize") {
        const sid = `sess-${sessions.size + 1}`;
        sessions.set(sid, true);
        lastInitProtocol = msg.params?.protocolVersion ?? "2025-06-18";
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Mcp-Session-Id": sid,
        });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              protocolVersion: "2025-06-18",
              capabilities: { tools: {}, resources: {} },
              serverInfo: { name: "orivion-studio", version: "1.0.0" },
            },
          }),
        );
        return;
      }

      if (msg.method === "tools/list") {
        assert.ok(req.headers["mcp-session-id"], "Expected Mcp-Session-Id header on tools/list");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              tools: [
                { name: "get_project_state", description: "Inspect project" },
                { name: "render_frame_preview", description: "Render preview" },
              ],
            },
          }),
        );
        return;
      }

      if (msg.method === "resources/list") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              resources: [{ uri: "orivion://guide/architecture", name: "Guide" }],
            },
          }),
        );
        return;
      }

      if (msg.method === "tools/call") {
        assert.equal(req.headers["mcp-protocol-version"], "2025-06-18");
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: msg.id,
            result: {
              content: [{ type: "text", text: `called:${msg.params?.name}` }],
            },
          }),
        );
        return;
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: msg.id, error: { code: -32601, message: "Unknown method" } }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        port,
        setToken: (next) => {
          currentToken = next;
        },
        getStats: () => ({
          activeSessions: sessions.size,
          deleteCount,
          lastInitProtocol,
          seenNotifications: [...seenNotifications],
        }),
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test("config rejects non-loopback hosts by default and redacts tokens", () => {
  assert.throws(() => normalizeEndpointUrl("http://example.com:47291/mcp"), /non-loopback/i);
  assert.throws(() => normalizeEndpointUrl("https://10.0.0.5/mcp"), /non-loopback/i);
  assert.equal(normalizeEndpointUrl("http://127.0.0.1:47291"), "http://127.0.0.1:47291/mcp");
  assert.equal(normalizeEndpointUrl("http://localhost:48000/mcp"), "http://localhost:48000/mcp");
  assert.equal(redactToken("a".repeat(64)), "aaaaaa...aaaa");
});

test("config auto-discovers mcp-server.json and respects env/CLI precedence", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "orivion-mcp-test-"));
  const cfgPath = path.join(tmpDir, "mcp-server.json");
  const fileToken = "1".repeat(64);
  fs.writeFileSync(cfgPath, JSON.stringify({ enabled: true, port: 47333, token: fileToken }), "utf8");

  try {
    const auto = resolveOrivionConfig({ configPath: cfgPath }, {});
    assert.equal(auto.url, "http://127.0.0.1:47333/mcp");
    assert.equal(auto.token, fileToken);
    assert.equal(auto.tokenSource, "local-config");
    assert.equal(auto.localConfigEnabled, true);

    const envToken = "2".repeat(64);
    const fromEnv = resolveOrivionConfig({ configPath: cfgPath }, { ORIVION_MCP_TOKEN: envToken, ORIVION_MCP_PORT: "47444" });
    assert.equal(fromEnv.url, "http://127.0.0.1:47444/mcp");
    assert.equal(fromEnv.token, envToken);
    assert.equal(fromEnv.tokenSource, "env");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("stdio bridge subprocess completes full MCP session, token rotation reload, and DELETE cleanup", async () => {
  const token1 = "a".repeat(64);
  const token2 = "b".repeat(64);
  const mock = await startMockOrivionServer({ token: token1 });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "orivion-mcp-sub-"));
  const cfgPath = path.join(tmpDir, "mcp-server.json");
  fs.writeFileSync(cfgPath, JSON.stringify({ enabled: true, port: mock.port, token: token1 }), "utf8");

  try {
    const child = spawn(process.execPath, [BIN_PATH, "--config", cfgPath], {
      env: { PATH: process.env.PATH },
      stdio: ["pipe", "pipe", "pipe"],
    });

    const stdoutLines = [];
    let stderrText = "";
    let stdoutBuf = "";
    let lineWaiters = [];

    child.stdout.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      while (stdoutBuf.includes("\n")) {
        const idx = stdoutBuf.indexOf("\n");
        const line = stdoutBuf.slice(0, idx);
        stdoutBuf = stdoutBuf.slice(idx + 1);
        stdoutLines.push(line);
        const nextWaiter = lineWaiters.shift();
        if (nextWaiter) nextWaiter(line);
      }
    });
    child.stderr.on("data", (chunk) => {
      stderrText += chunk.toString("utf8");
    });

    const readNextJson = () =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for stdout line. stderr=${stderrText}`)), 5000);
        lineWaiters.push((line) => {
          clearTimeout(timer);
          resolve(JSON.parse(line));
        });
      });

    // 1. initialize
    const p1 = readNextJson();
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1.0" } } })}\n`,
    );
    const r1 = await p1;
    assert.equal(r1.id, 1);
    assert.equal(r1.result.serverInfo.name, "orivion-studio");

    // 2. notifications/initialized (must produce ZERO stdout output)
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

    // 3. tools/list
    const p2 = readNextJson();
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`);
    const r2 = await p2;
    assert.equal(r2.id, 2);
    assert.equal(r2.result.tools.length, 2);

    // 4. Simulate token rotation in Orivion Studio & mcp-server.json; bridge should auto-reload on 401!
    mock.setToken(token2);
    fs.writeFileSync(cfgPath, JSON.stringify({ enabled: true, port: mock.port, token: token2 }), "utf8");

    const p3 = readNextJson();
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_project_state", arguments: {} } })}\n`,
    );
    const r3 = await p3;
    assert.equal(r3.id, 3);
    assert.equal(r3.result.content[0].text, "called:get_project_state");

    // 5. Close stdin and verify clean exit + DELETE /mcp cleanup
    const exitCode = await new Promise((resolve) => {
      child.once("exit", (code) => resolve(code));
      child.stdin.end();
    });

    assert.equal(exitCode, 0);
    assert.equal(stdoutLines.length, 3, "Only 3 request responses should ever appear on stdout");
    const stats = mock.getStats();
    assert.equal(stats.deleteCount, 1, "Expected DELETE /mcp session cleanup on stdin EOF");
    assert.deepEqual(stats.seenNotifications, ["notifications/initialized"]);
  } finally {
    await mock.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("bridge serves offline discovery catalog (19 tools, 3 resources) and actionable error on live tools/call when offline", async () => {
  // Reserve and close an ephemeral port to guarantee ECONNREFUSED
  const closedPort = await new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

  const child = spawn(process.execPath, [BIN_PATH, "--port", String(closedPort), "--token", "c".repeat(64)], {
    env: { PATH: process.env.PATH },
    stdio: ["pipe", "pipe", "pipe"],
  });

  let stdout = "";
  child.stdout.on("data", (d) => {
    stdout += d.toString("utf8");
  });

  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list", params: {} })}\n`);
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "get_project_state", arguments: {} } })}\n`);
  child.stdin.end();

  const exitCode = await new Promise((resolve) => child.once("exit", resolve));
  assert.equal(exitCode, 0);
  const responses = stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(responses.length, 4);

  const byId = new Map(responses.map((r) => [r.id, r]));
  assert.equal(byId.get(1).result.serverInfo.name, "orivion-studio");
  assert.equal(byId.get(2).result.tools.length, 19);
  assert.equal(byId.get(3).result.resources.length, 3);
  assert.equal(byId.get(9).error.code, -32000);
  assert.match(byId.get(9).error.message, /Preferences → MCP Server/);
  assert.match(byId.get(9).error.message, /orivion\.studio/);
});

test("doctor mode verifies live server and reports redacted token", async () => {
  const token = "d".repeat(64);
  const mock = await startMockOrivionServer({ token });
  try {
    let out = "";
    const code = await runDoctor(
      { port: mock.port, token },
      {},
      { write: (s) => { out += s; } },
    );
    assert.equal(code, 0);
    assert.match(out, /Tools ready:\s+2/);
    assert.match(out, /Resources:\s+1/);
    assert.match(out, /Status:\s+OK/);
    assert.ok(!out.includes(token), "Full token must never be printed by --doctor");
  } finally {
    await mock.close();
  }
});
