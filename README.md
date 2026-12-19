# Orivion Studio MCP Server & Agent Plugin

[![Orivion Studio MCP server](https://glama.ai/mcp/servers/KimsonPL/orivion-mcp/badges/score.svg)](https://glama.ai/mcp/servers/KimsonPL/orivion-mcp)

![Orivion Studio](assets/banner.jpg)

Official **Model Context Protocol (MCP)** stdio bridge and multi-agent plugin for **[Orivion Studio](https://orivion.studio)** — the WebGPU + Rust 2.5D/3D motion graphics and Blender-style node compositor for macOS, Windows, and Linux.

Connect **Antigravity, Claude Code, Claude Desktop, OpenAI Codex CLI, Cursor, or VS Code** directly to your open Orivion Studio composition to create and animate layers, wire procedural node graphs, build 2D/3D WebGPU particle systems and Helios 3D scenes, organize messy timelines, and visually inspect live rendered frames — with every multi-step edit wrapped in a single atomic Undo (`Cmd+Z` / `Ctrl+Z`).

> **Zero dependencies · Local-first loopback (`127.0.0.1`) · Auto-discovers your local Orivion Studio config · MIT-licensed bridge & skill**

---

## Requirements

1. **Orivion Studio 1.0+** installed on macOS, Windows, or Linux — [download the 7-day free trial (no credit card required)](https://orivion.studio).
2. Enable the built-in MCP server inside Orivion Studio:
   **Preferences → MCP Server → Enable MCP Server** (OFF by default; listens strictly on `http://127.0.0.1:47291/mcp`).
3. **Node.js 18+** (only required for the `stdio` bridge; native Streamable HTTP clients can also connect directly to `http://127.0.0.1:47291/mcp`).

> **Zero-config token discovery:** When `ORIVION_MCP_TOKEN` is omitted, `orivion-mcp` automatically reads your local owner-only (`0600`) `mcp-server.json` written by Orivion Studio — so turning on MCP in Preferences is all you need.

---

## Quick Install

### Google Antigravity
```bash
agy plugin install https://github.com/KimsonPL/orivion-mcp
```
*(Or install just the universal skill via `npx skills add KimsonPL/orivion-mcp`.)*

### Claude Code
```bash
/plugin marketplace add KimsonPL/orivion-mcp
/plugin install orivion-studio@orivion-studio
```

### OpenAI Codex CLI
```bash
codex mcp add orivion-studio -- npx -y orivion-mcp
```
*(Optionally install the authoring skill too: `npx skills add KimsonPL/orivion-mcp`.)*

### Claude Desktop / Cursor / Windsurf (`mcpServers` JSON)
```json
{
  "mcpServers": {
    "orivion-studio": {
      "command": "npx",
      "args": ["-y", "orivion-mcp"]
    }
  }
}
```

### VS Code (`.vscode/mcp.json`)
```json
{
  "servers": {
    "orivion-studio": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "orivion-mcp"]
    }
  }
}
```

### Direct Streamable HTTP (No Node.js Required)
If your MCP client natively supports Streamable HTTP headers, you can also connect directly to Orivion Studio without the `stdio` bridge:
```json
{
  "mcpServers": {
    "orivion-studio": {
      "url": "http://127.0.0.1:47291/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_ORIVION_MCP_TOKEN>"
      }
    }
  }
}
```

---

## Verify Your Connection (`--doctor`)

```bash
npx -y orivion-mcp --doctor
```

Checks your Node.js version, locates Orivion Studio's `mcp-server.json`, runs a live `initialize` + `tools/list` + `resources/list` handshake against `127.0.0.1:47291`, and reports exact setup steps if the app is offline.

---

## Included Tools (19) & Resources (3)

### Inspect & Visual Self-Verification
| Tool | Purpose |
| --- | --- |
| `get_project_state` | Project metadata, compositions, resolution, FPS, playhead, selection |
| `inspect_composition` | Full layer stack (index `0` = top-most), timing, blend modes, transforms, graph summaries |
| `inspect_layer_graph` | Complete node graph, params, links, and valid sockets for a layer |
| `search_nodes` | Search 300+ visible graphics, 3D Helios, particle, vector, text, color, driver, and audio nodes |
| `get_node_schema` | Exact input/output ports and parameter min/max/options/units for any node type |
| `render_frame_preview` | Render any frame via Orivion's live WebGPU compositor and return a PNG preview to the agent |

### Authoring, Animation & Atomic Undo
| Tool | Purpose |
| --- | --- |
| `manage_composition` | Create, switch, resize, or configure compositions, ChildComps, and playhead |
| `set_selection` | Select or clear layer selection in the active composition |
| `create_layer` | Create `solid`, `text`, `shape`, `particles`, `scene3d`, `primitive3d`, `camera`, `adjustment`, `empty`, `folder`, `drawing`, `audio`, or `bone` layers |
| `update_layers` | Batch-update timing, transforms, blend modes, parenting, folders, and 3D settings |
| `reorder_layers` | Re-stack layers cleanly in Timeline/Viewport order |
| `group_or_precompose_layers` | Group into Timeline folders, ungroup, or precompose into nested compositions |
| `duplicate_layers` / `delete_layers` | Duplicate or delete unlocked layers |
| `set_layer_keyframes` | Keyframe transform, opacity, camera, audio, or time-remap tracks with easing |
| `edit_layer_graph` | Atomically add/update/remove nodes and port links with type validation & auto-layout |
| `set_node_keyframes` | Keyframe any animatable node parameter (glow, blur, particle rate, 3D coords, colors) |
| `list_and_apply_preset` | Browse and apply built-in graphics and audio node stack presets |
| `transaction` | Group multi-step edits into one atomic `Cmd+Z` / `Ctrl+Z` Undo step (`begin` / `commit` / `rollback`) |

### Built-in Resources
- `orivion://guide/architecture` — Isotropic comp units (`±1.0` short side), Scene-linear 16f HDR rules, particle/VFX & 3D recipes
- `orivion://catalog/nodes` — Compact JSON catalog of every visible graphics and audio node
- `orivion://catalog/presets` — Built-in graphics and audio node stack presets

---

## Configuration Overrides

Auto-discovery works out of the box, or you can override any setting via environment variables or CLI flags:

| Environment Variable | CLI Flag | Default | Description |
| --- | --- | --- | --- |
| `ORIVION_MCP_TOKEN` | `--token <hex>` | Auto-read from `mcp-server.json` | 64-char hex Bearer token from Preferences → MCP Server |
| `ORIVION_MCP_PORT` | `--port <num>` | `47291` (or `mcp-server.json`) | Loopback port override (`1024..65535`) |
| `ORIVION_MCP_URL` | `--url <url>` | `http://127.0.0.1:47291/mcp` | Full loopback endpoint override |
| `ORIVION_MCP_CONFIG_PATH` | `--config <path>` | OS `userData/mcp-server.json` | Explicit path to Orivion Studio's MCP config file |

---

## Security Model

- **OFF by default** inside Orivion Studio until explicitly toggled ON in Preferences.
- **Strictly loopback (`127.0.0.1` / `localhost`)** — both Orivion Studio and `orivion-mcp` refuse external network hosts by default.
- **No filesystem, shell, OS, or export access** — MCP operates strictly on the open composition in memory; you stay in full control of saving and exporting.
- **256-bit Bearer authentication** stored with owner-only (`0600`) file permissions and verified in constant time; browser `Origin` headers are rejected to block CSRF.

---

## Links

- **Website & 7-Day Free Trial:** [https://orivion.studio](https://orivion.studio)
- **MCP Documentation:** [https://orivion.studio/docs/mcp-ai-automation](https://orivion.studio/docs/mcp-ai-automation)
- **Architecture Deep Dive:** [https://orivion.studio/architecture](https://orivion.studio/architecture)
- **Glama MCP Directory:** [glama.ai/mcp/servers/KimsonPL/orivion-mcp](https://glama.ai/mcp/servers/KimsonPL/orivion-mcp) — browse tools, inspect quality scores, or test with [MCP Inspector](https://glama.ai/mcp/inspector)

## License

This MCP bridge, plugin manifests, and agent skill are licensed under the **MIT License** (see [LICENSE](LICENSE)). Orivion Studio desktop software is licensed separately at [orivion.studio](https://orivion.studio).
