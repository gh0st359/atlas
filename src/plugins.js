import { configure, config, hash } from "./store.js";
import { validateFlow } from "./missions.js";
import { read } from "./files.js";

export function inspectPlugin(root, file) {
  const raw = read(root, file);
  if (raw.length > 80000) throw Error("Plugin exceeds 80,000 characters.");
  const data = JSON.parse(raw);
  if (
    !/^[a-z][a-z0-9-]{0,47}$/.test(data?.name) ||
    typeof data.name !== "string" ||
    typeof data.version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(data.version)
  )
    throw Error("Choose a lowercase plugin name and a numeric x.y.z version.");
  const stages = validateFlow(data.stages);
  if (stages.some((s) => s.model || s.kind === "patch"))
    throw Error("Workflow plugins cannot choose models or submit patches.");
  return { name: data.name, version: data.version, stages, digest: hash(raw) };
}
export function plugins() {
  return Object.values(config().plugins || {});
}
export function plugin(name) {
  const value = plugins().find((p) => p.name === name);
  if (!value) throw Error("Unknown plugin. See atlas plugin list.");
  return value;
}
export function updatePlugin(item, remove = false) {
  configure((c) => {
    c.plugins ??= {};
    if (remove) delete c.plugins[item.name];
    else {
      if (Object.hasOwn(c.plugins, item.name))
        throw Error(
          "Remove the existing plugin before installing a different version.",
        );
      c.plugins[item.name] = item;
    }
  });
  return plugins();
}
