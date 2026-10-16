export function createToolRegistry(toolModules) {
  const toolsByName = new Map();

  for (const tool of toolModules) {
    const name = tool.definition.name;
    if (toolsByName.has(name)) throw new Error(`Duplicate MCP tool name: ${name}`);
    toolsByName.set(name, tool);
  }

  return Object.freeze({
    list: () => toolModules.map((tool) => ({
      ...tool.definition,
      _meta: {
        ...tool.definition._meta,
        ui: { resourceUri: RESULT_WIDGET_URI, visibility: ["model"] },
        "openai/outputTemplate": RESULT_WIDGET_URI,
      },
    })),
    get: (name) => toolsByName.get(name),
  });
}
import { RESULT_WIDGET_URI } from "../lib/result-widget.mjs";
