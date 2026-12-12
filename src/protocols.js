// Internal transcript stays provider-neutral, including across model switches.
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { home } from "./store.js";
import { headers } from "./models.js";

const data = (i) => "data:" + i.mime + ";base64," + i.data;
const json = JSON.stringify;
const id = () => "call_" + randomUUID().replaceAll("-", "").slice(0, 20);
function parseArgs(raw) {
  if (typeof raw !== "string") return raw || {};
  try {
    return JSON.parse(raw || "{}");
  } catch {
    throw Error(
      "Model returned incomplete tool arguments. Retry with smaller edits.",
    );
  }
}
function grouped(messages, convert) {
  const result = [];
  for (const m of messages) {
    const role = m.role === "assistant" ? "assistant" : "user";
    if (result.at(-1)?.role !== role) result.push({ role, content: [] });
    result.at(-1).content.push(...convert(m));
  }
  return result;
}
export function request(p, { system, messages, tools, reasoning }) {
  const model = p.model;
  const effort = reasoning && reasoning !== "off" ? reasoning : undefined;
  const common = { model, stream: true };
  if (p.api === "anthropic") {
    const list = grouped(messages, (m) =>
      m.role === "tool"
        ? [
            {
              type: "tool_result",
              tool_use_id: m.id,
              content: m.text,
              is_error: !!m.error,
            },
          ]
        : [
            ...(m.images || []).map((i) => ({
              type: "image",
              source: { type: "base64", media_type: i.mime, data: i.data },
            })),
            ...(m.text ? [{ type: "text", text: m.text }] : []),
            ...(m.calls || []).map((c) => ({
              type: "tool_use",
              name: c.name,
              id: c.id,
              input: c.args,
            })),
          ],
    );
    return [
      "/messages",
      {
        ...common,
        system,
        max_tokens: p.maxTokens || 8192,
        messages: list,
        ...(effort
          ? { thinking: { type: "adaptive" }, output_config: { effort } }
          : {}),
        tools: tools.map(({ parameters, ...t }) => ({
          ...t,
          input_schema: parameters,
        })),
      },
    ];
  }
  if (p.api === "gemini") {
    const contents = grouped(messages, (m) =>
      m.role === "tool"
        ? [{ functionResponse: { name: m.name, response: { output: m.text } } }]
        : [
            ...(m.images || []).map((i) => ({
              inlineData: { mimeType: i.mime, data: i.data },
            })),
            ...(m.text ? [{ text: m.text }] : []),
            ...(m.calls || []).map((c) => ({
              functionCall: { name: c.name, args: c.args },
              thoughtSignature: c.signature,
            })),
          ],
    ).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: m.content,
    }));
    return [
      "/models/" + encodeURIComponent(model) + ":streamGenerateContent?alt=sse",
      {
        systemInstruction: { parts: [{ text: system }] },
        contents,
        tools: tools.length
          ? [
              {
                functionDeclarations: tools.map(({ parameters, ...t }) => ({
                  ...t,
                  parametersJsonSchema: parameters,
                })),
              },
            ]
          : undefined,
      },
    ];
  }
  if (p.api === "responses") {
    const input = messages.flatMap((m) => {
      if (m.role === "tool")
        return [
          { type: "function_call_output", call_id: m.id, output: m.text },
        ];
      if (m.role === "user")
        return [
          {
            role: "user",
            content: [
              { type: "input_text", text: m.text },
              ...(m.images || []).map((i) => ({
                type: "input_image",
                image_url: data(i),
              })),
            ],
          },
        ];
      return [
        ...(m.encrypted || []),
        ...(m.text ? [{ role: "assistant", content: m.text }] : []),
        ...(m.calls || []).map((c) => ({
          type: "function_call",
          call_id: c.id,
          name: c.name,
          arguments: json(c.args),
        })),
      ];
    });
    return [
      "/responses",
      {
        ...common,
        instructions: system,
        input,
        store: false,
        include: ["reasoning.encrypted_content"],
        reasoning: effort ? { effort } : undefined,
        tools: tools.map((t) => ({ type: "function", ...t, strict: false })),
      },
    ];
  }
  const list = messages.map((m) => {
    if (m.role === "tool")
      return { role: "tool", tool_call_id: m.id, content: m.text };
    if (m.role === "assistant")
      return {
        role: "assistant",
        content: m.text || null,
        reasoning_content: m.reasoningContent,
        tool_calls: m.calls?.length
          ? m.calls.map((c) => ({
              id: c.id,
              type: "function",
              function: { name: c.name, arguments: json(c.args) },
            }))
          : undefined,
      };
    return {
      role: "user",
      content: m.images?.length
        ? [
            { type: "text", text: m.text },
            ...m.images.map((i) => ({
              type: "image_url",
              image_url: { url: data(i) },
            })),
          ]
        : m.text,
    };
  });
  return [
    "/chat/completions",
    {
      ...common,
      messages: [{ role: "system", content: system }, ...list],
      stream_options:
        p.streamUsage === false ? undefined : { include_usage: true },
      reasoning_effort: effort,
      tools: tools.length
        ? tools.map((t) => ({ type: "function", function: t }))
        : undefined,
    },
  ];
}

// Decode full SSE frames, including split UTF-8 characters and CRLF boundaries.
export async function* frames(body) {
  const decoder = new TextDecoder();
  let buffer = "",
    lines = [];
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, { stream: true });
    let end;
    while ((end = buffer.indexOf("\n")) !== -1) {
      const line = buffer.slice(0, end).trimEnd();
      buffer = buffer.slice(end + 1);
      if (line.startsWith("data:")) lines.push(line.slice(5).trimStart());
      if (!line && lines.length) {
        const payload = lines.join("\n");
        lines = [];
        if (payload === "[DONE]") return;
        yield JSON.parse(payload);
      }
    }
  }
  if (buffer.startsWith("data:")) lines.push(buffer.slice(5).trim());
  if (lines.length && lines[0] !== "[DONE]") yield JSON.parse(lines.join("\n"));
}
async function send(p, route, payload, signal, emit) {
  for (let i = 0; ; i++) {
    signal.throwIfAborted();
    const r = await fetch(p.baseUrl + route, {
      method: "POST",
      redirect: "error",
      headers: headers(p),
      body: json(payload),
      signal,
    });
    if (r.ok) return r;
    if (i < 2 && [429, 500, 502, 503, 504, 529].includes(r.status)) {
      await r.body?.cancel();
      const ms = Math.min(
        15000,
        Number(r.headers.get("retry-after")) * 1000 || 1000 * 2 ** i,
      );
      emit({
        type: "status",
        text: "HTTP " + r.status + " · retrying in " + ms / 1000 + "s",
      });
      await delay(ms, undefined, { signal });
      continue;
    }
    let message = (await r.text()).slice(0, 2000);
    try {
      message = JSON.parse(message).error.message || message;
    } catch {}
    if (p.key) message = message.replaceAll(p.key, "[redacted]");
    throw Error(p.name + " · HTTP " + r.status + " · " + message);
  }
}
function usage(m, u) {
  if (!u) return;
  m.usage.input =
    u.prompt_tokens ??
    u.input_tokens ??
    u.promptTokenCount ??
    u.inputTokens ??
    m.usage.input;
  m.usage.output =
    u.completion_tokens ??
    u.output_tokens ??
    u.candidatesTokenCount ??
    u.outputTokens ??
    m.usage.output;
}
async function bedrock(p, ctx, signal, accept) {
  const { BedrockRuntimeClient, ConverseStreamCommand } =
    await import("@aws-sdk/client-bedrock-runtime");
  const client = new BedrockRuntimeClient(p.region ? { region: p.region } : {});
  try {
    const messages = grouped(ctx.messages, (m) =>
      m.role === "tool"
        ? [
            {
              toolResult: {
                toolUseId: m.id,
                content: [{ text: m.text }],
                status: m.error ? "error" : "success",
              },
            },
          ]
        : [
            ...(m.images || []).map((i) => ({
              image: {
                format: i.mime.split("/")[1],
                source: { bytes: Buffer.from(i.data, "base64") },
              },
            })),
            ...(m.text ? [{ text: m.text }] : []),
            ...(m.calls || []).map((c) => ({
              toolUse: { name: c.name, toolUseId: c.id, input: c.args },
            })),
          ],
    );
    const { stream } = await client.send(
      new ConverseStreamCommand({
        modelId: p.model,
        system: [{ text: ctx.system }],
        messages,
        toolConfig: ctx.tools.length
          ? {
              tools: ctx.tools.map(({ parameters, ...t }) => ({
                toolSpec: { ...t, inputSchema: { json: parameters } },
              })),
            }
          : undefined,
      }),
      { abortSignal: signal },
    );
    for await (const part of stream) accept(part);
  } finally {
    client.destroy();
  }
}
export async function complete(p, ctx, signal, emit) {
  const m = {
    role: "assistant",
    model: p.id + "/" + p.model,
    text: "",
    calls: [],
    usage: { input: 0, output: 0 },
  };
  const chunks = new Map();
  const text = (value) => {
    if (value) {
      m.text += value;
      emit({ type: "delta", text: value });
    }
  };
  function append(index, key, name, fragment) {
    const c = chunks.get(index) || { id: key || id(), name: "", raw: "" };
    if (key) c.id = key;
    if (name) c.name += name;
    if (fragment) c.raw += fragment;
    chunks.set(index, c);
  }
  let finished = false;
  function accept(e) {
    if (e.error || e.type === "response.failed")
      throw Error(
        e.error?.message || e.response?.error?.message || "Provider error",
      );
    if (e.type === "response.incomplete")
      throw Error("Response truncated by provider");
    usage(
      m,
      e.usage ||
        e.message?.usage ||
        e.response?.usage ||
        e.usageMetadata ||
        e.metadata?.usage,
    );
    if (p.api === "bedrock") {
      const start = e.contentBlockStart,
        delta = e.contentBlockDelta;
      const t = start?.start?.toolUse;
      if (t) append(start.contentBlockIndex, t.toolUseId, t.name);
      if (delta?.delta?.toolUse)
        append(delta.contentBlockIndex, null, null, delta.delta.toolUse.input);
      text(delta?.delta?.text);
      if (e.messageStop?.stopReason === "max_tokens")
        throw Error("Model output limit reached");
      if (e.messageStop) finished = true;
    } else if (p.api === "anthropic") {
      const b = e.content_block;
      if (b?.type === "tool_use") append(e.index, b.id, b.name);
      if (e.delta?.type === "input_json_delta")
        append(e.index, null, null, e.delta.partial_json);
      text(e.delta?.text || b?.text);
      if (e.delta?.stop_reason === "max_tokens")
        throw Error("Model output limit reached");
      if (e.type === "message_stop") finished = true;
    } else if (p.api === "gemini") {
      const candidate = e.candidates?.[0];
      for (const b of candidate?.content?.parts || []) {
        if (!b.thought) text(b.text);
        if (b.functionCall)
          m.calls.push({
            id: id(),
            ...b.functionCall,
            signature: b.thoughtSignature,
          });
      }
      if (candidate?.finishReason && candidate.finishReason !== "STOP")
        throw Error("Gemini stopped: " + candidate.finishReason);
      if (candidate?.finishReason) finished = true;
    } else if (p.api === "responses") {
      if (
        e.type === "response.output_text.delta" ||
        e.type === "response.refusal.delta"
      )
        text(e.delta);
      if (e.type === "response.completed") {
        finished = true;
        for (const b of e.response.output) {
          if (b.type === "function_call")
            m.calls.push({
              id: b.call_id,
              name: b.name,
              args: parseArgs(b.arguments),
            });
          if (b.type === "reasoning" && b.encrypted_content)
            (m.encrypted ??= []).push(b);
        }
      }
    } else {
      const choice = e.choices?.[0],
        d = choice?.delta || choice?.message;
      text(d?.content);
      if (d?.reasoning_content)
        m.reasoningContent = (m.reasoningContent || "") + d.reasoning_content;
      for (const [i, t] of (d?.tool_calls || []).entries())
        append(t.index ?? i, t.id, t.function?.name, t.function?.arguments);
      if (choice?.finish_reason === "length")
        throw Error("Response exceeded the model output limit");
      if (choice?.finish_reason) finished = true;
    }
  }
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(300000)]);
  if (p.api === "extension") {
    // Only the account-level registry can opt in to running an installed module.
    if (!/^[a-z][a-z0-9_-]*$/.test(p.id)) throw Error("Invalid adapter name");
    const { stream } = await import(
      pathToFileURL(path.join(home, "providers", p.id + ".mjs")).href
    );
    for await (const event of stream({
      ...ctx,
      provider: p,
      signal: deadline,
    })) {
      deadline.throwIfAborted();
      if (event.type === "text") text(event.text);
      else if (event.type === "call")
        m.calls.push({
          id: event.id || id(),
          name: event.name,
          args: parseArgs(event.args),
        });
      else if (event.type === "done") {
        m.usage = event.usage || m.usage;
        finished = true;
        break;
      } else throw Error("Unknown provider event");
    }
  } else if (p.api === "bedrock") await bedrock(p, ctx, deadline, accept);
  else {
    const [route, payload] = request(p, ctx);
    const r = await send(p, route, payload, deadline, emit);
    if (r.headers.get("content-type")?.includes("application/json"))
      accept(await r.json());
    else for await (const frame of frames(r.body)) accept(frame);
  }
  for (const c of chunks.values())
    m.calls.push({ id: c.id, name: c.name, args: parseArgs(c.raw) });
  if (!finished) throw Error("Provider stream ended early. Please retry.");
  if (!m.calls.length && !m.text)
    throw Error("Empty model response. Check model capabilities.");
  return m;
}
