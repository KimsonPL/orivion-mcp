import { redactToken, resolveOrivionConfig } from "./config.mjs";
import { sendHttpRequest } from "./bridge.mjs";

export async function runDoctor(cliConfig = {}, env = process.env, stream = process.stdout) {
  const write = (line) => stream.write(`${line}\n`);
  write("Orivion Studio MCP Diagnostics");
  write("==============================");
  write(`Node.js:      ${process.version}`);

  let config;
  try {
    config = resolveOrivionConfig(cliConfig, env);
  } catch (err) {
    write(`Config error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }

  write(`Endpoint:     ${config.url}`);
  write(`Token source: ${config.tokenSource} (${redactToken(config.token)})`);
  write(`Config file:  ${config.localConfigPath ?? "(not found — launch Orivion Studio once)"}`);
  if (config.localConfigEnabled !== null) {
    write(`App setting:  enabled=${config.localConfigEnabled}`);
  }

  if (!config.token) {
    write("");
    write("Status: NOT CONFIGURED");
    write("Fix:    Open Orivion Studio → Preferences → MCP Server → Enable MCP Server");
    write("        (or export ORIVION_MCP_TOKEN=<token>).");
    return 1;
  }

  let sessionId = null;
  try {
    const initRes = await sendHttpRequest({
      url: config.url,
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "orivion-mcp-doctor", version: "1.0.0" },
        },
      }),
      timeoutMs: 6000,
    });

    if (initRes.statusCode === 401) {
      write("");
      write("Status: AUTH FAILED (HTTP 401)");
      write("Fix:    Token mismatch. Copy the current token from Preferences → MCP Server");
      write("        or unset ORIVION_MCP_TOKEN so orivion-mcp reads mcp-server.json automatically.");
      return 1;
    }

    if (initRes.statusCode === 403) {
      write("");
      write("Status: ACCESS DENIED (HTTP 403)");
      write(`Detail: ${initRes.bodyText}`);
      return 1;
    }

    const initJson = JSON.parse(initRes.bodyText);
    if (initJson.error) {
      write("");
      write(`Status: RPC ERROR (${initJson.error.code}): ${initJson.error.message}`);
      return 1;
    }

    sessionId = initRes.headers?.["mcp-session-id"] || null;
    const serverInfo = initJson.result?.serverInfo;
    write("");
    write(`Connected:    ${serverInfo?.name ?? "orivion-studio"} v${serverInfo?.version ?? "?"}`);
    write(`Protocol:     ${initJson.result?.protocolVersion ?? "?"}`);

    const listHeaders = {
      Authorization: `Bearer ${config.token}`,
      ...(sessionId ? { "Mcp-Session-Id": sessionId } : {}),
    };

    const [toolsRes, resRes] = await Promise.all([
      sendHttpRequest({
        url: config.url,
        method: "POST",
        headers: listHeaders,
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
        timeoutMs: 6000,
      }),
      sendHttpRequest({
        url: config.url,
        method: "POST",
        headers: listHeaders,
        body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list", params: {} }),
        timeoutMs: 6000,
      }),
    ]);

    const toolsCount = JSON.parse(toolsRes.bodyText)?.result?.tools?.length ?? 0;
    const resCount = JSON.parse(resRes.bodyText)?.result?.resources?.length ?? 0;
    write(`Tools ready:  ${toolsCount}`);
    write(`Resources:    ${resCount}`);
    write("Status:       OK — ready for MCP clients.");
    return 0;
  } catch (err) {
    write("");
    if (err?.code === "ECONNREFUSED") {
      write("Status: OFFLINE (connection refused)");
      write("Fix:    Launch Orivion Studio and turn ON Preferences → MCP Server.");
      write("        Need Orivion Studio? 7-day free trial: https://orivion.studio");
    } else {
      write(`Status: ERROR — ${err instanceof Error ? err.message : String(err)}`);
    }
    return 1;
  } finally {
    if (sessionId && config.token) {
      try {
        await sendHttpRequest({
          url: config.url,
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${config.token}`,
            "Mcp-Session-Id": sessionId,
          },
          timeoutMs: 1500,
        });
      } catch {
        // Ignore cleanup failure.
      }
    }
  }
}
