#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createOrivionBridge } from "../src/bridge.mjs";
import { runDoctor } from "../src/doctor.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));

function parseArgs(argv) {
  const args = {
    help: false,
    version: false,
    doctor: false,
    url: null,
    port: null,
    token: null,
    configPath: null,
    allowNonLoopback: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "-h" || flag === "--help") {
      args.help = true;
    } else if (flag === "-v" || flag === "--version") {
      args.version = true;
    } else if (flag === "--doctor" || flag === "doctor") {
      args.doctor = true;
    } else if (flag === "--url" && argv[i + 1]) {
      args.url = argv[++i];
    } else if (flag.startsWith("--url=")) {
      args.url = flag.slice("--url=".length);
    } else if (flag === "--port" && argv[i + 1]) {
      args.port = argv[++i];
    } else if (flag.startsWith("--port=")) {
      args.port = flag.slice("--port=".length);
    } else if (flag === "--token" && argv[i + 1]) {
      args.token = argv[++i];
    } else if (flag.startsWith("--token=")) {
      args.token = flag.slice("--token=".length);
    } else if (flag === "--config" && argv[i + 1]) {
      args.configPath = argv[++i];
    } else if (flag.startsWith("--config=")) {
      args.configPath = flag.slice("--config=".length);
    } else if (flag === "--allow-non-loopback") {
      args.allowNonLoopback = true;
    } else {
      throw new Error(`Unknown argument: ${flag}. Run "orivion-mcp --help" for usage.`);
    }
  }
  return args;
}

function printHelp() {
  process.stdout.write(`orivion-mcp v${pkg.version}
Local MCP stdio bridge for Orivion Studio (https://orivion.studio)

Usage:
  orivion-mcp [options]
  orivion-mcp --doctor

Options:
  --doctor              Test connection to the running Orivion Studio MCP server
  --port <port>         Override loopback port (default: 47291 or mcp-server.json)
  --url <url>           Override loopback endpoint URL (default: http://127.0.0.1:47291/mcp)
  --token <token>       Explicit 64-hex Bearer token (auto-reads mcp-server.json if omitted)
  --config <path>       Explicit path to Orivion Studio's mcp-server.json
  -v, --version         Print version
  -h, --help            Show this help

Environment variables:
  ORIVION_MCP_TOKEN        Optional Bearer token override
  ORIVION_MCP_PORT         Optional loopback port override
  ORIVION_MCP_URL          Optional loopback endpoint URL override
  ORIVION_MCP_CONFIG_PATH  Optional path to mcp-server.json

Setup:
  1. Launch Orivion Studio (https://orivion.studio)
  2. Open Preferences → MCP Server and toggle Enable MCP Server ON
  3. Connect any MCP client (Antigravity, Claude Code, Codex, Cursor, VS Code)
`);
}

async function main() {
  let cli;
  try {
    cli = parseArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`[orivion-mcp] ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(2);
  }

  if (cli.help) {
    printHelp();
    process.exit(0);
  }

  if (cli.version) {
    process.stdout.write(`${pkg.version}\n`);
    process.exit(0);
  }

  if (cli.doctor) {
    const code = await runDoctor(cli);
    process.exit(code);
  }

  let bridge;
  try {
    bridge = createOrivionBridge({ cliConfig: cli });
  } catch (err) {
    process.stderr.write(`[orivion-mcp] ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }

  const handle = bridge.start();

  const onSignal = () => {
    void handle.close().finally(() => process.exit(0));
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  await handle.done;
}

main().catch((err) => {
  process.stderr.write(`[orivion-mcp] Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
