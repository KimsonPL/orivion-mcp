import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const DEFAULT_PORT = 47291;
export const DEFAULT_HOST = "127.0.0.1";
export const CONFIG_FILE_NAME = "mcp-server.json";

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);

/**
 * Return candidate paths for Orivion Studio's local `mcp-server.json`
 * created by Electron's `app.getPath("userData")`.
 */
export function getDefaultConfigCandidates(platform = process.platform, env = process.env, homedir = os.homedir()) {
  const appNames = ["Orivion Studio", "orivion-studio"];
  const bases = [];

  if (platform === "darwin") {
    bases.push(path.join(homedir, "Library", "Application Support"));
  } else if (platform === "win32") {
    if (env.APPDATA) bases.push(env.APPDATA);
    bases.push(path.join(homedir, "AppData", "Roaming"));
  } else {
    if (env.XDG_CONFIG_HOME) bases.push(env.XDG_CONFIG_HOME);
    bases.push(path.join(homedir, ".config"));
  }

  const seen = new Set();
  const candidates = [];
  for (const base of bases) {
    for (const appName of appNames) {
      const candidate = path.join(base, appName, CONFIG_FILE_NAME);
      if (!seen.has(candidate)) {
        seen.add(candidate);
        candidates.push(candidate);
      }
    }
  }
  return candidates;
}

export function isLoopbackHostname(hostname) {
  if (typeof hostname !== "string") return false;
  return LOOPBACK_HOSTS.has(hostname.trim().toLowerCase());
}

export function normalizeEndpointUrl(rawUrl, { allowNonLoopback = false } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid Orivion MCP URL: "${rawUrl}". Expected http://127.0.0.1:<port>/mcp.`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported Orivion MCP URL protocol "${parsed.protocol}". Expected http:.`);
  }
  if (!allowNonLoopback && !isLoopbackHostname(parsed.hostname)) {
    throw new Error(
      `Refusing non-loopback Orivion MCP host "${parsed.hostname}". Orivion Studio's MCP server is loopback-only (127.0.0.1 / localhost).`,
    );
  }
  if (!parsed.pathname || parsed.pathname === "/") {
    parsed.pathname = "/mcp";
  }
  return parsed.toString();
}

export function normalizePort(value, fallback = DEFAULT_PORT) {
  if (value === undefined || value === null || value === "") return fallback;
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1024 || num > 65535) {
    throw new Error(`Invalid Orivion MCP port "${value}". Expected integer in 1024..65535.`);
  }
  return num;
}

export function readLocalMcpConfigFile(explicitPath = null, options = {}) {
  const candidates = explicitPath
    ? [explicitPath]
    : getDefaultConfigCandidates(options.platform, options.env, options.homedir);

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") continue;
      return {
        path: filePath,
        enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : null,
        port: Number.isInteger(parsed.port) ? parsed.port : null,
        token: typeof parsed.token === "string" && parsed.token.trim() ? parsed.token.trim() : null,
      };
    } catch {
      // Ignore unreadable or partially-written files and keep checking fallbacks.
    }
  }
  return null;
}

export function redactToken(token) {
  if (typeof token !== "string" || token.length < 12) return token ? "****" : "(none)";
  return `${token.slice(0, 6)}...${token.slice(-4)}`;
}

/**
 * Resolve endpoint URL, Bearer token, and diagnostic metadata.
 * Priority: CLI args > environment variables > local Orivion Studio `mcp-server.json`.
 */
export function resolveOrivionConfig(cli = {}, env = process.env, options = {}) {
  const allowNonLoopback = Boolean(cli.allowNonLoopback);
  const explicitConfigPath = cli.configPath || env.ORIVION_MCP_CONFIG_PATH || null;
  const localConfig = readLocalMcpConfigFile(explicitConfigPath, {
    platform: options.platform,
    env,
    homedir: options.homedir,
  });

  const rawUrl = cli.url || env.ORIVION_MCP_URL || null;
  const rawPort = cli.port ?? env.ORIVION_MCP_PORT ?? localConfig?.port ?? DEFAULT_PORT;

  let url;
  if (rawUrl) {
    url = normalizeEndpointUrl(rawUrl, { allowNonLoopback });
  } else {
    const port = normalizePort(rawPort, DEFAULT_PORT);
    url = `http://${DEFAULT_HOST}:${port}/mcp`;
  }

  let token = null;
  let tokenSource = "none";
  if (typeof cli.token === "string" && cli.token.trim()) {
    token = cli.token.trim();
    tokenSource = "cli";
  } else if (typeof env.ORIVION_MCP_TOKEN === "string" && env.ORIVION_MCP_TOKEN.trim()) {
    token = env.ORIVION_MCP_TOKEN.trim();
    tokenSource = "env";
  } else if (localConfig?.token) {
    token = localConfig.token;
    tokenSource = "local-config";
  }

  return {
    url,
    token,
    tokenSource,
    localConfigPath: localConfig?.path ?? null,
    localConfigEnabled: localConfig?.enabled ?? null,
    allowNonLoopback,
  };
}
