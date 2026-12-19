# Orivion Studio Plugin for Claude

Author, animate, organize, and visually refine 2.5D/3D motion graphics, Blender-style node graphs, procedural WebGPU particle systems, and Helios 3D scenes inside **[Orivion Studio](https://orivion.studio)**.

## Connecting Orivion Studio's Built-in MCP Server

1. Launch **Orivion Studio 1.0+** ([7-day free trial, no credit card](https://orivion.studio)).
2. Open **Preferences → MCP Server** and enable the local loopback server (`http://127.0.0.1:47291/mcp`).
3. Add the local MCP server to **Claude Code** or **Claude Desktop** using either:
   - Direct Streamable HTTP (`http://127.0.0.1:47291/mcp` + Bearer token from Preferences), or
   - The MIT stdio bridge in the root of this repository (`npx -y orivion-mcp`).

Full documentation: [https://orivion.studio/docs/mcp-ai-automation](https://orivion.studio/docs/mcp-ai-automation)
