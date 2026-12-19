---
name: orivion-studio
description: >-
  Author, animate, organize, and visually refine 2.5D/3D motion graphics,
  Blender-style node graphs, procedural particle systems, Helios 3D scenes,
  and procedural audio inside a running Orivion Studio desktop session via
  its local MCP server. Use whenever the user asks to create, edit, animate,
  inspect, clean up, or troubleshoot a composition in Orivion Studio.
---

# Orivion Studio — Motion Graphics & Node Compositing Skill

This skill guides AI agents working with **Orivion Studio** over its local Model Context Protocol (MCP) server (`19` tools, `3` `orivion://` resources).

## Prerequisites

- The user must have **Orivion Studio** running locally with **Preferences -> MCP Server -> Enable MCP Server** turned ON (default endpoint: `http://127.0.0.1:47291/mcp`).
- If a tool call reports `connection refused` or `Unauthorized`, guide the user to enable **Preferences -> MCP Server** in Orivion Studio (or run `npx orivion-mcp --doctor`) rather than retrying blindly.

## Golden Workflow (Always Follow)

1. **Inspect before editing:**
   - Call `get_project_state` and `inspect_composition` first so you know resolution, FPS, duration, active playhead frame, and existing layer stacking order.
   - Read `orivion://guide/architecture` on your first edit in a session if you need coordinate or VFX conventions.
2. **Never guess node IDs, ports, or parameter ranges:**
   - Call `search_nodes` and `get_node_schema` before calling `edit_layer_graph` or `set_node_keyframes`.
   - For polymorphic nodes (e.g. `gfx.mix`, `drv.switch`), pass sample `params` into `get_node_schema` to get exact resolved sockets.
3. **Wrap multi-step edits in a single atomic Undo step:**
   - Call `transaction({ action: "begin" })` before building or refactoring a scene, and `transaction({ action: "commit" })` when finished (or `rollback` on failure), so the user can undo the entire build with one `Cmd+Z` / `Ctrl+Z`.
4. **Visually verify and iterate — do not stop at draft 1:**
   - Call `render_frame_preview` across key frames of the timeline (e.g., intro/onset, mid-action peak, settle/end frame).
   - Inspect each rendered frame critically for framing, typography legibility, contrast, alignment, motion pacing, lighting/materials, and visual artifacts.
   - Refine and re-render until the composition looks studio-grade and genuinely matches the user's brief (never bolt on gratuitous effects that fight the requested aesthetic).

## Coordinate System & Units

- **Isotropic Comp Units (`u`):** The composition's short side spans `[-1.0, +1.0]` with origin `(0, 0)` at center.
  - On `1920x1080` (`16:9`): `x in [-1.778, +1.778]`, `y in [-1.0, +1.0]`.
  - Positive `y` moves **down** in 2D screen space; positive `z` moves closer to the camera.
- **Layer transforms:** `scaleX` / `scaleY` are unitless (`1.0 = 100%`), `opacity` is `0..1`, rotations are in **degrees**.
- **Layer stacking order:** In `inspect_composition` and `reorder_layers`, `layers[0]` is **TOP** (front-most) and `layers[layers.length - 1]` is **BOTTOM** (background plate).
- **Scene-linear 16f HDR working space:** Values above `1.0` (e.g., incandescent particle colors `[2.8, 1.6, 0.5, 1]` or high `gain`) drive physically realistic `gfx.glow` and `gfx.halation`.

## Safe Node Graph Editing (`edit_layer_graph`)

- Assign temporary IDs (`tempId`) to newly added nodes and wire them in `addLinks` inside the same atomic `edit_layer_graph` call.
- Wire sockets using exact port IDs from `get_node_schema` (for example `fromPort: "out"`, `toPort: "in"`, or parameter driver ports like `toPort: "param:radius"`).
- Keep `autoArrange: true` (default) so every node graph stays clean and readable in Orivion Studio's Node Editor.
- Prefer built-in starting stacks via `list_and_apply_preset` (action `list`, then `apply`) when a preset closely matches the user's goal, then inspect and customize its parameters.

## Common Recipes

### High-Craft Title Card / Lower Third
1. Create a dark/atmospheric `solid` background plate (`create_layer({ preset: "solid" })`) placed at the bottom of the stack.
2. Add crisp GPU vector `text` layers (`create_layer({ preset: "text" })`) with clear visual hierarchy (weight, size, spacing, contrast) and clean `shape` accents (`vec.primitive`).
3. Animate entrance and settle with `set_layer_keyframes` using eased curves (avoid stiff linear pops) and subtle staggered timing.
4. Optionally add a restrained top `adjustment` layer (`gfx.glow`, `gfx.halation`, `gfx.vignette`, or `gfx.filmGrain`) only when it elevates the requested style.
5. Render onset, hero hold, and exit frames via `render_frame_preview` and refine spacing, contrast, and timing.

### Procedural WebGPU Particles & VFX
1. Use `create_layer({ preset: "particles" })` (default chain: `psim.emitter` + `psim.particle` + `psim.effector` -> `psim.system` -> `gfx.output`) with `blendMode: "add"` for luminous sparks, fire, or light trails.
2. Inspect the created graph (`inspect_layer_graph`) and check schemas (`get_node_schema`) before keyframing burst emission (`set_node_keyframes`), gravity, drag, curl turbulence, HDR colors, and trails.
3. Verify ignition, peak expansion, and decay frames with `render_frame_preview`.

### Helios 3D Scenes
1. Use `create_layer({ preset: "scene3d" })` (or `primitive3d` + `camera`) to build native 3D primitives, lights, materials, and cameras inside Orivion's WebGPU 3D renderer.
2. Inspect and refine lighting contrast, specular highlights, camera framing, and depth of field via `render_frame_preview`.

### Timeline Cleanup & Organization
1. Call `inspect_composition` to read all layers, timings, and kinds.
2. Sort logically (keep background plates at the highest indices / bottom of stack), group related layers into folders (`group_or_precompose_layers({ action: "group" })`) or nested ChildComps (`precompose`), and verify visual output is unchanged via `render_frame_preview`.

## Tool Reference Summary

- **Inspect & Discover:** `get_project_state`, `inspect_composition`, `inspect_layer_graph`, `search_nodes`, `get_node_schema`, `render_frame_preview`
- **Compositions & Selection:** `manage_composition`, `set_selection`
- **Layers & Hierarchy:** `create_layer`, `update_layers`, `reorder_layers`, `group_or_precompose_layers`, `duplicate_layers`, `delete_layers`
- **Animation & Nodes:** `set_layer_keyframes`, `edit_layer_graph`, `set_node_keyframes`, `list_and_apply_preset`
- **Atomic Undo:** `transaction`
- **Resources:** `orivion://guide/architecture`, `orivion://catalog/nodes`, `orivion://catalog/presets`
