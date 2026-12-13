import defaultScriptSource from "../../examples/default-script.js?raw";

export const DEFAULT_SCRIPT_SOURCE: string = defaultScriptSource;

export const DEFAULT_SCRIPT_PATH = "examples/default-script.js";

export const isDefaultScriptSource = (source: string): boolean =>
  source.trim() === DEFAULT_SCRIPT_SOURCE.trim();
