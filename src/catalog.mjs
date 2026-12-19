// Public MCP tool & resource schema mirror used when Orivion Studio is not yet running
// (enables clean client handshake & MCP Inspector discovery before launching the desktop app).

export const OFFLINE_SERVER_INSTRUCTIONS = "Orivion Studio local MCP server. Always inspect the composition (get_project_state / inspect_composition) and look up node schemas (search_nodes / get_node_schema) before editing node graphs. Read orivion://guide/architecture for coordinate units (isotropic comp units ±1 short side), particle systems, Helios 3D scenes, and visual self-verification with render_frame_preview. Wrap multi-step creations in transaction(action='begin' ... action='commit') so the user can undo everything in one Cmd+Z.";

export const OFFLINE_TOOLS = Object.freeze([
  {
    "name": "get_project_state",
    "description": "Inspect the currently open Orivion Studio project: project name, read-only status, compositions (id, name, dimensions, fps, duration, bg, childComp), active composition ID, current playhead frame, and selected layer IDs.",
    "inputSchema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    }
  },
  {
    "name": "inspect_composition",
    "description": "List all layers in the active (or specified) composition in visual stacking order (index 0 = top-most layer, last index = bottom/background), including id, name, kind, input type, timing (inFrame/outFrame), enabled/locked, folderId, parentId, blendMode, transform, animated tracks, and node graph summary.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "compId": {
          "type": "string",
          "description": "Optional composition ID. Defaults to the active composition."
        },
        "includeKeyframeValues": {
          "type": "boolean",
          "description": "If true, include full keyframe arrays for every animated layer property."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "inspect_layer_graph",
    "description": "Inspect the complete node graph (all nodes, parameter values, bypass flags, animated node tracks, links with resolved port IDs/indices, and valid input/output sockets) of a specific layer.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerId": {
          "type": "string",
          "description": "Target layer ID."
        },
        "compId": {
          "type": "string",
          "description": "Optional composition ID (defaults to active comp)."
        }
      },
      "required": [
        "layerId"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "search_nodes",
    "description": "Search Orivion Studio's node catalog (graphics, 3D Helios, particles, geometry/simulation, vector, text, color, filters, drivers, audio) by keyword, intent, category, or kind. Always call this or get_node_schema before authoring node graphs.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "description": "Search query (e.g. 'particle', 'glow', 'halation', 'fire', '3d sphere', 'noise', 'reverb'). Empty string lists top nodes."
        },
        "kind": {
          "type": "string",
          "enum": [
            "graphics",
            "audio"
          ],
          "description": "Optional filter by node kind."
        },
        "includeHidden": {
          "type": "boolean",
          "description": "Include legacy/hidden internal nodes (default false)."
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 50,
          "description": "Max results to return (default 20)."
        }
      },
      "required": [
        "query"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "get_node_schema",
    "description": "Return the exact parameter definitions (id, type, min, max, step, default, options, unit, description), input ports (id, index, type, multi, structure), and output ports (id, index, type) for one or more node types. Supports passing sample params to inspect polymorphic nodes like gfx.mix or drv.switch.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "nodeTypes": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "maxItems": 16,
          "description": "List of nodeType IDs (e.g. ['psim.emitter', 'psim.system', 'gfx.glow'])."
        },
        "sampleParamsByType": {
          "type": "object",
          "description": "Optional map of nodeType -> param object for inspecting polymorphic ports."
        }
      },
      "required": [
        "nodeTypes"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "render_frame_preview",
    "description": "Render a frame of the active (or specified) composition using Orivion's live WebGPU compositor and return a downscaled preview PNG (max 768 px longest side) so you can visually inspect and refine your work.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "frame": {
          "type": "integer",
          "minimum": 0,
          "description": "Composition frame index to render (defaults to current playhead frame)."
        },
        "compId": {
          "type": "string",
          "description": "Optional composition ID (defaults to active composition)."
        },
        "maxDimension": {
          "type": "integer",
          "minimum": 128,
          "maximum": 768,
          "description": "Longest edge in pixels (clamped to 128..768, default 640)."
        }
      },
      "additionalProperties": false
    }
  },
  {
    "name": "manage_composition",
    "description": "Switch active composition, create a new composition, update composition settings (name, fps, durationFrames, bg), resize a composition (scale-content or preserve-px), create a ChildComp, or move the playhead frame.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "action": {
          "type": "string",
          "enum": [
            "switch",
            "create",
            "update_settings",
            "resize",
            "create_child_comp",
            "set_playhead"
          ]
        },
        "compId": {
          "type": "string",
          "description": "Target composition ID for switch/update_settings/create_child_comp."
        },
        "name": {
          "type": "string",
          "description": "Composition name."
        },
        "width": {
          "type": "integer",
          "minimum": 16,
          "maximum": 8192
        },
        "height": {
          "type": "integer",
          "minimum": 16,
          "maximum": 8192
        },
        "fps": {
          "type": "number",
          "minimum": 1,
          "maximum": 120
        },
        "durationFrames": {
          "type": "integer",
          "minimum": 1,
          "maximum": 108000
        },
        "bg": {
          "type": "string",
          "description": "Background hex color (e.g. '#05070f' or 'transparent')."
        },
        "resizeMode": {
          "type": "string",
          "enum": [
            "scale-content",
            "preserve-px"
          ],
          "description": "Resize strategy for action='resize'."
        },
        "frame": {
          "type": "integer",
          "minimum": 0,
          "description": "Playhead frame for action='set_playhead'."
        }
      },
      "required": [
        "action"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "set_selection",
    "description": "Select specific layer IDs in the active composition (or pass [] to clear selection).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerIds": {
          "type": "array",
          "items": {
            "type": "string"
          }
        }
      },
      "required": [
        "layerIds"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "create_layer",
    "description": "Create a new layer in the active composition (solid, text, shape, particles, scene3d, primitive3d, camera, adjustment, empty/null, folder, drawing, audio, bone), configure its initial timing, transform, blendMode, text/solid/3D properties, and return the created layerId and node IDs.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "preset": {
          "type": "string",
          "enum": [
            "solid",
            "text",
            "shape",
            "particles",
            "scene3d",
            "primitive3d",
            "camera",
            "adjustment",
            "empty",
            "folder",
            "drawing",
            "audio",
            "bone"
          ],
          "description": "High-level layer type to create."
        },
        "name": {
          "type": "string",
          "description": "Display name for the layer."
        },
        "inFrame": {
          "type": "integer",
          "minimum": 0
        },
        "outFrame": {
          "type": "integer",
          "minimum": 1
        },
        "blendMode": {
          "type": "string"
        },
        "enabled": {
          "type": "boolean"
        },
        "folderId": {
          "type": [
            "string",
            "null"
          ]
        },
        "parentId": {
          "type": [
            "string",
            "null"
          ]
        },
        "threeDLayer": {
          "type": "boolean"
        },
        "transform": {
          "type": "object",
          "properties": {
            "x": {
              "type": "number"
            },
            "y": {
              "type": "number"
            },
            "z": {
              "type": "number"
            },
            "rotation": {
              "type": "number"
            },
            "rotationX": {
              "type": "number"
            },
            "rotationY": {
              "type": "number"
            },
            "scaleX": {
              "type": "number"
            },
            "scaleY": {
              "type": "number"
            },
            "opacity": {
              "type": "number",
              "minimum": 0,
              "maximum": 1
            },
            "anchorX": {
              "type": "number"
            },
            "anchorY": {
              "type": "number"
            }
          },
          "additionalProperties": false
        },
        "solidColor": {
          "type": "string",
          "description": "Hex/CSS color when preset='solid' (e.g. '#050814')."
        },
        "text": {
          "type": "string",
          "description": "Initial text content when preset='text'."
        },
        "fontSize": {
          "type": "number",
          "description": "Initial font size when preset='text'."
        },
        "textColor": {
          "type": "string",
          "description": "Initial text fill color when preset='text'."
        },
        "primitiveKind": {
          "type": "string",
          "enum": [
            "cube",
            "sphere",
            "cylinder",
            "cone",
            "torus",
            "plane"
          ],
          "description": "3D primitive shape when preset='primitive3d'."
        },
        "insertIndex": {
          "type": "integer",
          "minimum": 0,
          "description": "Optional stacking index (0 = top-most, omit for default top insertion)."
        }
      },
      "required": [
        "preset"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "update_layers",
    "description": "Batch-update properties of one or more layers in the active composition: name, enabled, locked, inFrame, outFrame, stretch, blendMode, parentId, folderId, color, threeDLayer, adjustmentLayer, transform patch, and threePrimitive patch.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "updates": {
          "type": "array",
          "minItems": 1,
          "maxItems": 200,
          "items": {
            "type": "object",
            "properties": {
              "layerId": {
                "type": "string"
              },
              "name": {
                "type": "string"
              },
              "enabled": {
                "type": "boolean"
              },
              "locked": {
                "type": "boolean"
              },
              "inFrame": {
                "type": "integer",
                "minimum": 0
              },
              "outFrame": {
                "type": "integer",
                "minimum": 1
              },
              "stretch": {
                "type": "number",
                "minimum": 0.05,
                "maximum": 20
              },
              "blendMode": {
                "type": "string"
              },
              "parentId": {
                "type": [
                  "string",
                  "null"
                ]
              },
              "folderId": {
                "type": [
                  "string",
                  "null"
                ]
              },
              "color": {
                "type": "string"
              },
              "threeDLayer": {
                "type": "boolean"
              },
              "adjustmentLayer": {
                "type": "boolean"
              },
              "transform": {
                "type": "object",
                "properties": {
                  "x": {
                    "type": "number"
                  },
                  "y": {
                    "type": "number"
                  },
                  "z": {
                    "type": "number"
                  },
                  "rotation": {
                    "type": "number"
                  },
                  "rotationX": {
                    "type": "number"
                  },
                  "rotationY": {
                    "type": "number"
                  },
                  "scaleX": {
                    "type": "number"
                  },
                  "scaleY": {
                    "type": "number"
                  },
                  "opacity": {
                    "type": "number",
                    "minimum": 0,
                    "maximum": 1
                  },
                  "anchorX": {
                    "type": "number"
                  },
                  "anchorY": {
                    "type": "number"
                  }
                },
                "additionalProperties": false
              },
              "threePrimitive": {
                "type": "object"
              }
            },
            "required": [
              "layerId"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "updates"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "reorder_layers",
    "description": "Reorder layers in the active composition. Provide orderedLayerIds (index 0 = top-most layer, last = bottom/background); any omitted existing layers stay appended in their current relative order. Ideal for sorting layers by inFrame, outFrame, type, or name.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "orderedLayerIds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "description": "Desired layer IDs from top (index 0) to bottom."
        }
      },
      "required": [
        "orderedLayerIds"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "group_or_precompose_layers",
    "description": "Group layers into a Timeline folder ('group'), ungroup folders ('ungroup'), or precompose layers into a nested composition ('precompose').",
    "inputSchema": {
      "type": "object",
      "properties": {
        "action": {
          "type": "string",
          "enum": [
            "group",
            "ungroup",
            "precompose"
          ]
        },
        "layerIds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1
        },
        "name": {
          "type": "string",
          "description": "Folder or precomposition name."
        }
      },
      "required": [
        "action",
        "layerIds"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "duplicate_layers",
    "description": "Duplicate one or more layers in the active composition and return old -> new layer IDs.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerIds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "maxItems": 50
        }
      },
      "required": [
        "layerIds"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "delete_layers",
    "description": "Delete one or more unlocked layers from the active composition.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerIds": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "maxItems": 100
        }
      },
      "required": [
        "layerIds"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "set_layer_keyframes",
    "description": "Add, update, or clear keyframes on a layer's animatable properties (x, y, z, rotation, rotationX, rotationY, scaleX, scaleY, opacity, anchorX, anchorY, volume, pan, cameraZoom, cameraFocusDistance, timeRemap, etc.) with easing curves.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerId": {
          "type": "string"
        },
        "tracks": {
          "type": "array",
          "minItems": 1,
          "maxItems": 30,
          "items": {
            "type": "object",
            "properties": {
              "property": {
                "type": "string",
                "description": "Layer PropKey (e.g. 'opacity', 'x', 'y', 'scaleX', 'rotation')."
              },
              "replace": {
                "type": "boolean",
                "description": "If true, clear existing keyframes on this track first."
              },
              "keyframes": {
                "type": "array",
                "items": {
                  "type": "object",
                  "properties": {
                    "frame": {
                      "type": "number"
                    },
                    "value": {
                      "type": "number"
                    },
                    "easing": {
                      "type": "object",
                      "properties": {
                        "shape": {
                          "type": "string",
                          "enum": [
                            "linear",
                            "sine",
                            "quad",
                            "cubic",
                            "quart",
                            "quint",
                            "expo",
                            "circ",
                            "back",
                            "elastic",
                            "bounce",
                            "hold",
                            "custom"
                          ]
                        },
                        "dir": {
                          "type": "string",
                          "enum": [
                            "auto",
                            "in",
                            "out",
                            "inOut"
                          ]
                        },
                        "bezier": {
                          "type": "array",
                          "items": {
                            "type": "number"
                          },
                          "minItems": 4,
                          "maxItems": 4
                        },
                        "strength": {
                          "type": "number"
                        },
                        "frequency": {
                          "type": "number"
                        }
                      },
                      "additionalProperties": false
                    }
                  },
                  "required": [
                    "frame",
                    "value"
                  ],
                  "additionalProperties": false
                }
              }
            },
            "required": [
              "property",
              "keyframes"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "layerId",
        "tracks"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "edit_layer_graph",
    "description": "Atomically add/update/remove nodes and links inside a layer's node graph with full type/port validation, cycle detection, and automatic clean column layout. Assign tempId to new nodes and reference them in addLinks within the same call.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerId": {
          "type": "string"
        },
        "replaceGraph": {
          "type": "boolean",
          "description": "If true, replace all existing non-output nodes and links before applying addNodes/addLinks (keeps or creates the layer output node)."
        },
        "addNodes": {
          "type": "array",
          "maxItems": 120,
          "items": {
            "type": "object",
            "properties": {
              "tempId": {
                "type": "string",
                "description": "Temporary handle you can reference inside addLinks in this same call."
              },
              "nodeType": {
                "type": "string",
                "description": "Registered NodeDef type (from search_nodes / get_node_schema)."
              },
              "params": {
                "type": "object",
                "description": "Initial parameter overrides."
              },
              "label": {
                "type": "string"
              },
              "bypass": {
                "type": "boolean"
              },
              "x": {
                "type": "number"
              },
              "y": {
                "type": "number"
              }
            },
            "required": [
              "nodeType"
            ],
            "additionalProperties": false
          }
        },
        "updateNodes": {
          "type": "array",
          "maxItems": 120,
          "items": {
            "type": "object",
            "properties": {
              "nodeId": {
                "type": "string"
              },
              "params": {
                "type": "object"
              },
              "label": {
                "type": "string"
              },
              "bypass": {
                "type": "boolean"
              },
              "x": {
                "type": "number"
              },
              "y": {
                "type": "number"
              }
            },
            "required": [
              "nodeId"
            ],
            "additionalProperties": false
          }
        },
        "removeNodes": {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        "removeLinks": {
          "type": "array",
          "items": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string"
              },
              "fromPort": {
                "type": [
                  "string",
                  "integer"
                ]
              },
              "to": {
                "type": "string"
              },
              "toPort": {
                "type": [
                  "string",
                  "integer"
                ]
              }
            },
            "additionalProperties": false
          }
        },
        "addLinks": {
          "type": "array",
          "maxItems": 250,
          "items": {
            "type": "object",
            "properties": {
              "from": {
                "type": "string",
                "description": "Existing nodeId or tempId from addNodes."
              },
              "fromPort": {
                "type": [
                  "string",
                  "integer"
                ],
                "description": "Output port ID, label, or 0-based index (defaults to 0)."
              },
              "to": {
                "type": "string",
                "description": "Existing nodeId or tempId from addNodes (or 'OUTPUT' for the layer's output node)."
              },
              "toPort": {
                "type": [
                  "string",
                  "integer"
                ],
                "description": "Input port ID (e.g. 'in', 'param:radius'), param ID, label, or 0-based index (defaults to 0)."
              }
            },
            "required": [
              "from",
              "to"
            ],
            "additionalProperties": false
          }
        },
        "autoArrange": {
          "type": "boolean",
          "description": "Automatically arrange node cards into clean non-overlapping columns (default true)."
        }
      },
      "required": [
        "layerId"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "set_node_keyframes",
    "description": "Set or replace keyframe tracks on any animatable node parameter inside a layer's node graph (e.g. particle emission rate, glow intensity, blur radius, 3D position, color).",
    "inputSchema": {
      "type": "object",
      "properties": {
        "layerId": {
          "type": "string"
        },
        "nodeId": {
          "type": "string"
        },
        "param": {
          "type": "string",
          "description": "Parameter ID on the node."
        },
        "keyframes": {
          "type": "array",
          "description": "Ordered keyframes (pass [] to clear animation track).",
          "items": {
            "type": "object",
            "properties": {
              "frame": {
                "type": "number"
              },
              "value": {},
              "easing": {
                "type": "object",
                "properties": {
                  "type": {
                    "type": "string",
                    "enum": [
                      "linear",
                      "easeIn",
                      "easeOut",
                      "easeInOut",
                      "sine",
                      "cubic",
                      "quad",
                      "quart",
                      "quint",
                      "expo",
                      "circ",
                      "back",
                      "bounce",
                      "elastic",
                      "bezier"
                    ]
                  },
                  "bezier": {
                    "type": "array",
                    "items": {
                      "type": "number"
                    },
                    "minItems": 4,
                    "maxItems": 4
                  }
                },
                "additionalProperties": false
              }
            },
            "required": [
              "frame",
              "value"
            ],
            "additionalProperties": false
          }
        }
      },
      "required": [
        "layerId",
        "nodeId",
        "param",
        "keyframes"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "list_and_apply_preset",
    "description": "List Orivion Studio's built-in node stack presets (action='list') or instantiate a preset's nodes & links onto a target layer (action='apply').",
    "inputSchema": {
      "type": "object",
      "properties": {
        "action": {
          "type": "string",
          "enum": [
            "list",
            "apply"
          ]
        },
        "kind": {
          "type": "string",
          "enum": [
            "graphics",
            "audio"
          ]
        },
        "presetId": {
          "type": "string",
          "description": "Preset ID from action='list' (required for action='apply')."
        },
        "layerId": {
          "type": "string",
          "description": "Target layer ID (required for action='apply')."
        },
        "replaceExisting": {
          "type": "boolean",
          "description": "If true, replace existing non-output nodes on the layer with the preset (default true)."
        }
      },
      "required": [
        "action"
      ],
      "additionalProperties": false
    }
  },
  {
    "name": "transaction",
    "description": "Group multiple MCP edits into a single atomic Undo (Cmd+Z) step. Call action='begin' before a multi-step scene build, action='commit' when finished, or action='rollback' to revert all uncommitted changes.",
    "inputSchema": {
      "type": "object",
      "properties": {
        "action": {
          "type": "string",
          "enum": [
            "begin",
            "commit",
            "rollback"
          ]
        }
      },
      "required": [
        "action"
      ],
      "additionalProperties": false
    }
  }
]);

export const OFFLINE_RESOURCES = Object.freeze([
  {
    "uri": "orivion://guide/architecture",
    "name": "Orivion Studio Architecture & Authoring Guide",
    "description": "Coordinate units, layer kinds, particle/VFX recipes, Helios 3D scene rules, keyframe easing, and visual verification best practices for building anything in Orivion Studio.",
    "mimeType": "text/markdown"
  },
  {
    "uri": "orivion://catalog/nodes",
    "name": "Orivion Node Catalog (Visible Nodes)",
    "description": "Compact JSON index of every visible graphics and audio node in Orivion Studio (type, title, family, category, description). Call get_node_schema for full ports and parameter ranges.",
    "mimeType": "application/json"
  },
  {
    "uri": "orivion://catalog/presets",
    "name": "Orivion Built-in Node Stack Presets",
    "description": "Catalog of built-in graphics and audio node stack presets (including particles, lighting, glitch, smoke, and sound design) usable as inspiration or applied via list_and_apply_preset.",
    "mimeType": "application/json"
  }
]);
