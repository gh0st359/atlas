import { builtinModels } from "@earendil-works/pi-ai/providers/all";
import { createProvider, envApiKeyAuth } from "@earendil-works/pi-ai";
import { openAICompletionsApi } from "@earendil-works/pi-ai/api/openai-completions.lazy";
import { openAIResponsesApi } from "@earendil-works/pi-ai/api/openai-responses.lazy";
import { anthropicMessagesApi } from "@earendil-works/pi-ai/api/anthropic-messages.lazy";
import lockfile from "proper-lockfile";
import { mkdirSync } from "node:fs";
import { config, configure, configPath, home } from "./store.js";

export const credentials = {
  async read(id) {
    return config().keys[id];
  },
  async list() {
    return Object.entries(config().keys).map(([providerId, { type }]) => ({
      providerId,
      type,
    }));
  },
  async modify(id, fn) {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    const release = await lockfile.lock(configPath + ".oauth", {
      realpath: false,
      retries: { retries: 40, minTimeout: 100, maxTimeout: 500 },
    });
    try {
      const next = await fn(await this.read(id));
      configure((c) => {
        if (next) c.keys[id] = next;
        else delete c.keys[id];
      });
      return next;
    } finally {
      await release();
    }
  },
  async delete(id) {
    return this.modify(id, async () => undefined);
  },
};
const apis = {
  "openai-completions": openAICompletionsApi,
  "openai-responses": openAIResponsesApi,
  "anthropic-messages": anthropicMessagesApi,
};
function custom(
  provider,
  { baseUrl, models, api = "openai-completions", env, headers },
) {
  if (
    !/^[a-z][a-z0-9_-]*$/.test(provider) ||
    provider in Object.prototype ||
    !Object.hasOwn(apis, api)
  )
    throw Error("Invalid provider or API");
  const url = new URL(baseUrl);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw Error("Use an HTTP(S) endpoint without embedded credentials");
  return createProvider({
    id: provider,
    baseUrl,
    headers,
    api: apis[api](),
    auth: {
      apiKey: env
        ? envApiKeyAuth(provider, [env])
        : {
            name: provider,
            resolve: async () => ({
              auth: {
                apiKey: (await credentials.read(provider))?.key || "local",
              },
            }),
          },
    },
    models: models.map(
      ({
        id,
        contextWindow = 32768,
        maxTokens = 8192,
        reasoning = false,
        vision = false,
        compat,
        cost,
      }) => {
        if (!id?.trim()) throw Error("A model ID is required");
        return {
          provider,
          id,
          name: id,
          api,
          baseUrl,
          contextWindow,
          maxTokens,
          reasoning,
          compat,
          input: vision ? ["text", "image"] : ["text"],
          cost: cost ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        };
      },
    ),
  });
}
export function registry() {
  const models = builtinModels({ credentials });
  for (const [id, spec] of Object.entries(config().providers)) {
    if (models.getProvider(id))
      throw Error("Custom provider conflicts with " + id);
    models.setProvider(custom(id, spec));
  }
  return models;
}
export const ref = (m) => m.provider + "/" + m.id;
export async function catalog(models = registry()) {
  const providers = await Promise.all(
    models
      .getProviders()
      .filter((p) => p.getModels().length)
      .map(async (p) => ({
        id: p.id,
        name: p.name,
        ready: !!(await models.checkAuth(p.id)),
        oauth: !!p.auth.oauth,
        apiKey: !!p.auth.apiKey,
        models: p
          .getModels()
          .map((m) => ({
            ref: ref(m),
            name: m.name,
            window: m.contextWindow,
            vision: m.input.includes("image"),
            reasoning: m.reasoning,
          })),
      })),
  );
  const c = config();
  const available = providers.filter((p) => p.ready).flatMap((p) => p.models);
  const selected =
    c.model ||
    available.find((m) =>
      /^(openai\/gpt-5-mini|anthropic\/claude-sonnet-4-6|google\/gemini-2.5-flash)$/.test(
        m.ref,
      ),
    )?.ref ||
    available[0]?.ref;
  return { providers, selected, reasoning: c.reasoning || "off" };
}
export function lookup(models, id) {
  if (!id)
    throw Error(
      "Connect a provider first with atlas login or Settings → Models.",
    );
  const [provider, ...name] = id.split("/");
  const m = models.getModel(provider, name.join("/"));
  if (!m)
    throw Error("Unknown model " + id + ". Run atlas models to see model IDs.");
  return m;
}
export function connect({ id, model, key, baseUrl, api }) {
  if (!id || id in Object.prototype) throw Error("Invalid provider name");
  const builtin = builtinModels().getProvider(id);
  let spec;
  if (baseUrl) {
    if (builtin) throw Error("Choose a unique name for your endpoint.");
    spec = { baseUrl, api, models: [{ id: model }] };
    custom(id, spec);
  } else {
    if (!registry().getProvider(id)) throw Error("Unknown provider");
    if (model) lookup(registry(), id + "/" + model);
  }
  configure((c) => {
    if (spec) c.providers[id] = spec;
    if (key?.trim()) c.keys[id] = { type: "api_key", key: key.trim() };
    else if (spec) delete c.keys[id];
    if (model) c.model = id + "/" + model;
  });
}
