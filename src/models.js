import {
  protect,
  reveal,
  forget,
  hasTemporary,
  setTemporary,
} from "./credentials.js";
import { config, configure } from "./store.js";

// Catalog entries are hints for offline setup. A model ID is never restricted to this list.
const presets = {
  openai: [
    "OpenAI",
    "https://api.openai.com/v1",
    "gpt-5-mini gpt-5 gpt-4.1 gpt-4o o3",
    "responses",
  ],
  anthropic: [
    "Anthropic",
    "https://api.anthropic.com/v1",
    "claude-sonnet-4-6 claude-opus-4-6 claude-haiku-4-5",
    "anthropic",
  ],
  google: [
    "Google Gemini",
    "https://generativelanguage.googleapis.com/v1beta",
    "gemini-2.5-flash gemini-2.5-pro gemini-3-flash-preview",
    "gemini",
    "GEMINI_API_KEY",
  ],
  deepseek: [
    "DeepSeek",
    "https://api.deepseek.com",
    "deepseek-chat deepseek-reasoner deepseek-v4-flash deepseek-v4-pro",
  ],
  openrouter: [
    "OpenRouter",
    "https://openrouter.ai/api/v1",
    "openrouter/auto anthropic/claude-sonnet-4.6 openai/gpt-5-mini",
  ],
  ollama: [
    "Ollama",
    "http://localhost:11434/v1",
    "qwen3-coder:latest llama3.2:latest",
  ],
  lmstudio: ["LM Studio", "http://localhost:1234/v1", "local-model"],
  bedrock: ["Amazon Bedrock", "", "us.anthropic.claude-sonnet-4-6", "bedrock"],
  xai: ["xAI", "https://api.x.ai/v1", "grok-4 grok-4-fast-reasoning"],
  groq: [
    "Groq",
    "https://api.groq.com/openai/v1",
    "openai/gpt-oss-120b llama-3.3-70b-versatile",
  ],
  mistral: [
    "Mistral",
    "https://api.mistral.ai/v1",
    "mistral-large-latest codestral-latest devstral-latest",
  ],
  together: [
    "Together AI",
    "https://api.together.xyz/v1",
    "Qwen/Qwen3-Coder-480B-A35B-Instruct-FP8",
  ],
  fireworks: [
    "Fireworks",
    "https://api.fireworks.ai/inference/v1",
    "accounts/fireworks/models/gpt-oss-120b",
  ],
  cerebras: ["Cerebras", "https://api.cerebras.ai/v1", "gpt-oss-120b"],
  huggingface: [
    "Hugging Face",
    "https://router.huggingface.co/v1",
    "Qwen/Qwen3-32B",
    "chat",
    "HF_TOKEN",
  ],
  nvidia: [
    "NVIDIA NIM",
    "https://integrate.api.nvidia.com/v1",
    "meta/llama-3.3-70b-instruct",
  ],
  moonshot: [
    "Moonshot AI",
    "https://api.moonshot.ai/v1",
    "kimi-k2.5 kimi-k2-thinking",
  ],
  zai: ["Z.ai", "https://api.z.ai/api/paas/v4", "glm-4.7 glm-5"],
  minimax: [
    "MiniMax",
    "https://api.minimax.io/v1",
    "MiniMax-M2.5 MiniMax-M2.1",
  ],
  qwen: [
    "Alibaba Cloud",
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
    "qwen3-coder-plus qwen-plus",
    "chat",
    "DASHSCOPE_API_KEY",
  ],
  perplexity: ["Perplexity", "https://api.perplexity.ai", "sonar-pro sonar"],
  github: [
    "GitHub Models",
    "https://models.github.ai/inference",
    "openai/gpt-4.1",
    "chat",
    "GITHUB_TOKEN",
  ],
  vercel: [
    "Vercel AI Gateway",
    "https://ai-gateway.vercel.sh/v1",
    "anthropic/claude-sonnet-4.6",
    "chat",
    "AI_GATEWAY_API_KEY",
  ],
  cohere: [
    "Cohere",
    "https://api.cohere.com/compatibility/v1",
    "command-a-03-2025",
  ],
  sambanova: ["SambaNova", "https://api.sambanova.ai/v1", "DeepSeek-R1"],
  nebius: ["Nebius", "https://api.studio.nebius.ai/v1", "openai/gpt-oss-120b"],
  opencode: ["OpenCode Zen", "https://opencode.ai/zen/v1", "glm-4.7"],
  siliconflow: [
    "SiliconFlow",
    "https://api.siliconflow.com/v1",
    "deepseek-ai/DeepSeek-V3",
  ],
};
export const protocols = ["chat", "responses", "anthropic", "gemini", "azure"];
export function registry(c = config()) {
  const result = new Map();
  for (const [
    id,
    [name, baseUrl, options, api = "chat", env = id.toUpperCase() + "_API_KEY"],
  ] of Object.entries(presets)) {
    result.set(id, { id, name, baseUrl, models: options.split(" "), api, env });
  }
  for (const [id, spec] of Object.entries(c.providers)) {
    if (result.has(id)) throw Error("Provider name already used: " + id);
    result.set(id, { name: id, api: "chat", ...spec, id });
  }
  for (const p of result.values()) {
    p.key = p.env ? process.env[p.env] : undefined;
    p.secret = c.keys[p.id];
    p.temporary = hasTemporary(p.id, p.baseUrl);
    p.ready =
      p.temporary ||
      !!p.key ||
      !!p.secret ||
      !!p.keyless ||
      (p.api === "bedrock" &&
        !!(
          process.env.AWS_PROFILE ||
          process.env.AWS_ACCESS_KEY_ID ||
          process.env.AWS_REGION
        ));
    const selected = c.model?.startsWith(p.id + "/")
      ? [c.model.slice(p.id.length + 1)]
      : [];
    p.models = [
      ...new Set([...selected, ...(c.discovered?.[p.id] || []), ...p.models]),
    ];
  }
  return result;
}
export function catalog() {
  const c = config();
  const providers = [...registry(c).values()].map(
    ({ id, name, models, ready, api, env, temporary }) => ({
      id,
      name,
      models,
      ready,
      api,
      env,
      stored: !!c.keys[id],
      temporary,
      legacy: typeof c.keys[id] === "string",
    }),
  );
  const first = providers.find((p) => p.ready);
  return {
    providers,
    selected: c.model || (first && first.id + "/" + first.models[0]),
    reasoning: c.reasoning || "off",
    protocols,
  };
}
export function lookup(id) {
  if (!id)
    throw Error(
      "Connect a provider with atlas login or choose a model in Settings.",
    );
  const [provider, ...parts] = id.split("/"),
    model = parts.join("/");
  const p = registry().get(provider);
  if (!p || !model.trim())
    throw Error("Use provider/model. Run atlas models for options.");
  if (!p.ready && !["ollama", "lmstudio", "bedrock"].includes(provider))
    throw Error("Set " + p.env + " or connect " + p.name + " in Settings.");
  return reveal({ ...p, model });
}
export function connect({
  id,
  model,
  key,
  baseUrl,
  api = "chat",
  sessionOnly = false,
}) {
  if (
    !/^[a-z][a-z0-9_-]*$/.test(id) ||
    id in Object.prototype ||
    !model?.trim()
  )
    throw Error("Enter a provider name and model ID.");
  const p = registry().get(id);
  if (baseUrl) {
    if (p) throw Error("Choose a new provider name.");
    const url = new URL(baseUrl);
    if (
      !protocols.includes(api) ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw Error("Invalid endpoint or protocol");
  } else if (!p) throw Error("Unknown provider");
  const url = baseUrl ? baseUrl.replace(/\/+$/, "") : p.baseUrl;
  if (
    sessionOnly &&
    key?.trim() &&
    process.env[p?.env || id.toUpperCase() + "_API_KEY"]
  )
    throw Error(
      "A provider environment variable is already set. Remove it before using a temporary key.",
    );
  configure((c) => {
    if (baseUrl)
      c.providers[id] = {
        api,
        models: [model],
        baseUrl: url,
        env: id.toUpperCase() + "_API_KEY",
        keyless: !key?.trim(),
      };
    if (key?.trim() && !sessionOnly) {
      const record = protect(id, url, key.trim());
      if (record.store !== "keychain") forget(id, url, c.keys[id]);
      c.keys[id] = record;
    }
    c.model = id + "/" + model.trim();
  });
  if (sessionOnly && key?.trim()) setTemporary(id, url, key.trim());
}
export function removeTemporary(id) {
  const p = registry().get(id);
  if (!p) throw Error("Unknown provider");
  setTemporary(id, p.baseUrl, null);
}
export function migrate() {
  const providers = registry(),
    moved = [];
  configure((c) => {
    for (const [id, value] of Object.entries(c.keys)) {
      if (typeof value === "string" && providers.has(id)) {
        c.keys[id] = protect(id, providers.get(id).baseUrl, value);
        moved.push(id);
      }
    }
  });
  return moved;
}
export function disconnect(id) {
  const provider = registry().get(id);
  if (!provider) throw Error("Unknown provider");
  configure((c) => {
    forget(id, provider.baseUrl, c.keys[id]);
    delete c.keys[id];
    delete c.providers[id];
    if (c.model?.startsWith(id + "/")) delete c.model;
    if (c.discovered) delete c.discovered[id];
  });
}
export function headers(p) {
  let auth = {};
  if (p.api === "anthropic")
    auth = { "anthropic-version": "2023-06-01", "x-api-key": p.key };
  else if (p.api === "gemini") auth = { "x-goog-api-key": p.key };
  else if (p.api === "azure") auth = { "api-key": p.key };
  else if (p.key) auth = { Authorization: "Bearer " + p.key };
  return { "Content-Type": "application/json", ...auth, ...p.headers };
}
export async function discover(id, signal = AbortSignal.timeout(15000)) {
  const p = registry().get(id);
  if (!p?.baseUrl) throw Error("Enter the model ID manually.");
  reveal(p);
  const res = await fetch(p.baseUrl + "/models", {
    headers: headers(p),
    signal,
    redirect: "error",
  });
  if (!res.ok)
    throw Error(
      "Model list unavailable (HTTP " +
        res.status +
        "). Enter a model ID manually.",
    );
  const body = await res.json();
  const names = (body.data || body.models || [])
    .map((m) => m.id || m.name?.replace(/^models\//, ""))
    .filter(
      (s) =>
        typeof s === "string" &&
        s.length > 0 &&
        s.length < 500 &&
        !/\p{Cc}/u.test(s),
    )
    .slice(0, 5000)
    .sort();
  if (!names.length) throw Error("No models found");
  configure((c) => {
    (c.discovered ??= {})[id] = names;
  });
  return names;
}
