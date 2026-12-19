import http from "node:http";
import https from "node:https";
import readline from "node:readline";
import { OFFLINE_RESOURCES, OFFLINE_SERVER_INSTRUCTIONS, OFFLINE_TOOLS } from "./catalog.mjs";
import { resolveOrivionConfig } from "./config.mjs";

const DEFAULT_TIMEOUT_MS = 50_000;
const PROBE_TIMEOUT_MS = 2_000;
const SHUTDOWN_TIMEOUT_MS = 1_500;
const SUPPORTED_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

function makeJsonRpcError(id, code, message, data) {
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    error: {
      code,
      message,
      ...(data !== undefined ? { data } : {}),
    },
  };
}

function makeJsonRpcResult(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result,
  };
}

/**
 * Low-level HTTP request helper using Node's native http/https modules so
 * loopback calls bypass corporate HTTP_PROXY env vars and never emit Origin headers.
 */
export function sendHttpRequest({ url, method = "POST", headers = {}, body = null, timeoutMs = DEFAULT_TIMEOUT_MS }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const transport = parsed.protocol === "https:" ? https : http;
    const payload = body !== null ? Buffer.from(body, "utf8") : null;

    const reqHeaders = {
      Accept: "application/json",
      ...headers,
    };
    if (payload !== null) {
      reqHeaders["Content-Type"] = "application/json";
      reqHeaders["Content-Length"] = String(payload.byteLength);
    }

    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
        path: `${parsed.pathname}${parsed.search}`,
        method,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            bodyText: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );

    req.on("timeout", () => {
      req.destroy(Object.assign(new Error(`Request timed out after ${timeoutMs} ms`), { code: "ETIMEDOUT" }));
    });

    req.on("error", (err) => {
      reject(err);
    });

    if (payload !== null) {
      req.write(payload);
    }
    req.end();
  });
}

function buildHelpfulOfflineError(url, cfg, err) {
  const code = err?.code || "";
  if (code === "ECONNREFUSED") {
    if (cfg.localConfigEnabled === false) {
      return (
        `Orivion Studio's MCP server is turned OFF (${url}). ` +
        "Open Orivion Studio → Preferences → MCP Server and toggle Enable MCP Server ON."
      );
    }
    return (
      `Cannot connect to Orivion Studio at ${url} (connection refused). ` +
      "Launch Orivion Studio and turn ON Preferences → MCP Server " +
      "(or download the 7-day free trial at https://orivion.studio)."
    );
  }
  if (code === "ETIMEDOUT") {
    return `Orivion Studio did not respond within timeout at ${url}. Check that the app is responsive.`;
  }
  return `Failed to reach Orivion Studio at ${url}: ${err instanceof Error ? err.message : String(err)}`;
}

/**
 * Create a stdio <-> Streamable HTTP MCP bridge bound to Orivion Studio's local server.
 *
 * When Orivion Studio is running, all MCP requests are proxied live over 127.0.0.1.
 * When Orivion Studio is not yet running (cold-start editor launch or MCP Inspector schema checks),
 * `initialize`, `ping`, `tools/list`, and `resources/list` cleanly serve Orivion Studio's static
 * public schemas and automatically establish a live session on the first live call once the app starts.
 */
export function createOrivionBridge(options = {}) {
  const {
    cliConfig = {},
    env = process.env,
    configOptions = {},
    input = process.stdin,
    output = process.stdout,
    errorOutput = process.stderr,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    httpRequest = sendHttpRequest,
  } = options;

  let config = resolveOrivionConfig(cliConfig, env, configOptions);
  let sessionId = null;
  let protocolVersion = null;
  let lastInitParams = null;
  let closed = false;
  let closingPromise = null;

  function logErr(message) {
    try {
      errorOutput.write(`[orivion-mcp] ${message}\n`);
    } catch {
      // Ignore broken stderr pipe.
    }
  }

  function writeMessage(obj) {
    if (closed) return;
    output.write(`${JSON.stringify(obj)}\n`);
  }

  function refreshAutoConfig() {
    if (config.tokenSource === "cli" || config.tokenSource === "env") {
      return false;
    }
    try {
      const next = resolveOrivionConfig(cliConfig, env, configOptions);
      const changed = next.url !== config.url || next.token !== config.token;
      config = next;
      return changed;
    } catch {
      return false;
    }
  }

  function buildHeaders() {
    const headers = {};
    if (config.token) {
      headers.Authorization = `Bearer ${config.token}`;
    }
    if (sessionId) {
      headers["Mcp-Session-Id"] = sessionId;
    }
    if (protocolVersion) {
      headers["MCP-Protocol-Version"] = protocolVersion;
    }
    return headers;
  }

  function buildOfflineDiscoveryResult(method, params) {
    if (method === "initialize") {
      const requested = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      const negotiated = SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0];
      protocolVersion = negotiated;
      return {
        protocolVersion: negotiated,
        capabilities: {
          tools: {},
          resources: {},
        },
        serverInfo: {
          name: "orivion-studio",
          version: "1.0.1",
        },
        instructions: OFFLINE_SERVER_INSTRUCTIONS,
      };
    }
    if (method === "ping") {
      return {};
    }
    if (method === "tools/list") {
      return { tools: OFFLINE_TOOLS };
    }
    if (method === "resources/list") {
      return { resources: OFFLINE_RESOURCES };
    }
    return null;
  }

  async function ensureLiveSessionBeforeCall() {
    if (sessionId || !config.token) return;
    try {
      const initRes = await httpRequest({
        url: config.url,
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: "bridge-lazy-init",
          method: "initialize",
          params: lastInitParams ?? {
            protocolVersion: protocolVersion ?? SUPPORTED_VERSIONS[0],
            capabilities: {},
            clientInfo: { name: "orivion-mcp-bridge", version: "1.0.1" },
          },
        }),
        timeoutMs: PROBE_TIMEOUT_MS,
      });
      const respSession = initRes.headers?.["mcp-session-id"];
      if (typeof respSession === "string" && respSession.trim()) {
        sessionId = respSession.trim();
      }
      if (initRes.statusCode === 200 && initRes.bodyText) {
        try {
          const parsed = JSON.parse(initRes.bodyText);
          if (typeof parsed?.result?.protocolVersion === "string") {
            protocolVersion = parsed.result.protocolVersion;
          }
        } catch {
          // Ignore parse errors on lazy init probe.
        }
      }
    } catch {
      // Let the actual request surface the detailed offline error.
    }
  }

  async function forwardPayload(message, allowRetry = true) {
    const hasId =
      message !== null &&
      typeof message === "object" &&
      !Array.isArray(message) &&
      Object.prototype.hasOwnProperty.call(message, "id");
    const msgId = hasId ? message.id : null;
    const method = typeof message?.method === "string" ? message.method : "";
    const isDiscoveryMethod =
      method === "initialize" || method === "ping" || method === "tools/list" || method === "resources/list";

    if (method === "initialize") {
      lastInitParams = message.params ?? null;
      sessionId = null;
    }

    if (!config.token) {
      refreshAutoConfig();
    }

    // If no local token exists yet, still serve discovery methods cleanly (for cold-start / MCP Inspector).
    if (!config.token) {
      if (!hasId) return;
      if (isDiscoveryMethod) {
        writeMessage(makeJsonRpcResult(msgId, buildOfflineDiscoveryResult(method, message.params)));
        return;
      }
      writeMessage(
        makeJsonRpcError(
          msgId,
          -32001,
          "Orivion Studio MCP Bearer token not found. Launch Orivion Studio, enable Preferences → MCP Server " +
            "(which writes mcp-server.json automatically), or set the ORIVION_MCP_TOKEN environment variable.",
        ),
      );
      return;
    }

    // If we previously initialized offline (no live sessionId yet) and the client now invokes a live call,
    // lazily initialize a live session with Orivion Studio first.
    if (!sessionId && method !== "initialize" && !method.startsWith("notifications/")) {
      await ensureLiveSessionBeforeCall();
    }

    let response;
    try {
      response = await httpRequest({
        url: config.url,
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(message),
        timeoutMs: isDiscoveryMethod && !sessionId ? Math.min(timeoutMs, PROBE_TIMEOUT_MS) : timeoutMs,
      });
    } catch (err) {
      // If local config might have changed port/token since startup, reload once and retry.
      if (allowRetry && refreshAutoConfig()) {
        return forwardPayload(message, false);
      }
      if (!hasId) {
        if (method !== "notifications/initialized") {
          logErr(buildHelpfulOfflineError(config.url, config, err));
        }
        return;
      }
      // Graceful offline discovery fallback when Orivion Studio desktop app is not running yet.
      if (isDiscoveryMethod) {
        writeMessage(makeJsonRpcResult(msgId, buildOfflineDiscoveryResult(method, message.params)));
        return;
      }
      writeMessage(makeJsonRpcError(msgId, -32000, buildHelpfulOfflineError(config.url, config, err)));
      return;
    }

    // Capture session id returned by initialize (or updated by server).
    const respSession = response.headers?.["mcp-session-id"];
    if (typeof respSession === "string" && respSession.trim()) {
      sessionId = respSession.trim();
    }

    // Auto-retry once on 401 if token was rotated in local mcp-server.json.
    // Preserve sessionId since regenerating the token in Orivion Studio keeps active sessions valid.
    if (response.statusCode === 401 && allowRetry && refreshAutoConfig()) {
      return forwardPayload(message, false);
    }

    // Notifications (HTTP 202 / 204 or empty body without request id) emit nothing on stdout.
    if (!hasId) {
      if (response.statusCode >= 400) {
        logErr(`Notification "${method}" returned HTTP ${response.statusCode}.`);
      }
      return;
    }

    if (response.statusCode === 401) {
      writeMessage(
        makeJsonRpcError(
          msgId,
          -32001,
          "Unauthorized (HTTP 401): Orivion Studio rejected the MCP Bearer token. " +
            "Copy the current token from Preferences → MCP Server, or unset ORIVION_MCP_TOKEN to auto-read mcp-server.json.",
        ),
      );
      return;
    }

    if (!response.bodyText || !response.bodyText.trim()) {
      if (response.statusCode >= 400) {
        writeMessage(
          makeJsonRpcError(
            msgId,
            -32000,
            `Orivion Studio returned HTTP ${response.statusCode} with an empty response body.`,
          ),
        );
      }
      return;
    }

    let parsed;
    try {
      parsed = JSON.parse(response.bodyText);
    } catch {
      writeMessage(
        makeJsonRpcError(
          msgId,
          -32603,
          `Orivion Studio returned non-JSON response (HTTP ${response.statusCode}).`,
        ),
      );
      return;
    }

    // Track negotiated MCP protocol version after successful initialize.
    if (method === "initialize" && typeof parsed?.result?.protocolVersion === "string") {
      protocolVersion = parsed.result.protocolVersion;
    }

    // Ensure id matches incoming request when server returns an error without echoing id.
    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      (parsed.id === undefined || parsed.id === null) &&
      msgId !== null
    ) {
      parsed.id = msgId;
    }

    writeMessage(parsed);
  }

  async function handleLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      writeMessage(makeJsonRpcError(null, -32700, "Parse error: invalid JSON on stdin."));
      return;
    }

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        await forwardPayload(item);
      }
      return;
    }

    await forwardPayload(parsed);
  }

  async function closeSession() {
    if (closingPromise) return closingPromise;
    closed = true;
    closingPromise = (async () => {
      if (!sessionId || !config.token) return;
      const sid = sessionId;
      sessionId = null;
      try {
        await httpRequest({
          url: config.url,
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${config.token}`,
            "Mcp-Session-Id": sid,
          },
          timeoutMs: SHUTDOWN_TIMEOUT_MS,
        });
      } catch {
        // Best-effort cleanup on exit.
      }
    })();
    return closingPromise;
  }

  function start() {
    const rl = readline.createInterface({
      input,
      crlfDelay: Infinity,
      terminal: false,
    });

    const pending = new Set();

    rl.on("line", (line) => {
      const task = handleLine(line)
        .catch((err) => {
          logErr(`Unhandled bridge error: ${err instanceof Error ? err.message : String(err)}`);
        })
        .finally(() => {
          pending.delete(task);
        });
      pending.add(task);
    });

    const done = new Promise((resolve) => {
      rl.once("close", async () => {
        await Promise.allSettled([...pending]);
        await closeSession();
        resolve();
      });
    });

    return {
      done,
      close: async () => {
        rl.close();
        await done;
      },
      getSessionId: () => sessionId,
      getConfig: () => ({ ...config }),
    };
  }

  return {
    start,
    handleLine,
    closeSession,
    getSessionId: () => sessionId,
    getConfig: () => ({ ...config }),
  };
}
