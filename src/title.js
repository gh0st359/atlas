// Extract the opening task locally. Never send an extra request or read file
// contents just to name a session.
const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const lead =
  /^(?:(?:hi|hello|hey|thanks)(?:[, ]+atlas)?[!,.:\s]+|atlas[,!:\s]+|(?:please|kindly|just|also|now)\s+|(?:could|would|can|will) you (?:please )?|(?:i(?:'d| would) like|i want|i need)(?: you)? to |(?:i need )?help me (?:to |with )?|in the current browser tab,\s*)/i;
const intent =
  /^(?:analy[sz]e|build|check|compare|create|debug|design|draft|explain|find|fix|implement|make|organize|plan|refactor|research|review|rewrite|show|solve|summari[sz]e|test|translate|update|write)\b/i;

function subject(sentence) {
  let s = sentence
    .trim()
    .replace(/^[#>*\s-]+/, "")
    .replaceAll("’", "'");
  let stripped = false;
  while (lead.test(s)) {
    stripped = true;
    s = s.replace(lead, "").trim();
  }
  s = s.replace(/[.!?。！？:,\s]+$/u, "");
  if (!s) return null;
  const task = intent.test(s);
  if (task) s = s.replace(/^(\w+) (?:me )?(?:an? |the )?/i, "$1 ");
  if (task || stripped) s = s.replace(/^[a-z]/, (c) => c.toUpperCase());
  return {
    text: s,
    score: (task ? 4 : stripped ? 3 : 0) + (s.length > 10 ? 1 : 0),
  };
}

function compact(text) {
  const parts = Array.from(graphemes.segment(text), (g) => g.segment);
  if (parts.length <= 50) return text;
  const short = parts.slice(0, 50).join("");
  // Prefer a complete clause or word to cutting through a name or emoji.
  const clause = short.split(
    /[,;:] | (?:and then|so that|using|including|with|that) /i,
  )[0];
  if (clause !== short && clause.length >= 20) return clause;
  const whole =
    parts[50] === " " ? short : short.substring(0, short.lastIndexOf(" "));
  if (whole.length >= 18)
    return whole.replace(
      /(?:[,;:]| (?:a|an|the|and|or|to|in|of|for|from|with|by))+$/i,
      "",
    );
  return parts.slice(0, 49).join("") + "…";
}

export function sessionTitle(prompt, files = []) {
  const clean = prompt
    .slice(0, 3000)
    .replace(/```[\s\S]*?(?:```|$)/g, " ")
    .replace(/https?:\/\/\S+/gi, (url) => {
      try {
        return new URL(url).hostname.replace(/^www\./, "");
      } catch {
        return "";
      }
    })
    .replace(
      /\b(?:bearer|password|api[_ -]?key|token|secret)\s*[:= ]\s*\S+|\b(?:sk-|ghp_|github_pat_)\S+/gi,
      "[hidden]",
    )
    .replace(/[*`]+/g, "")
    .replace(/[^\S\n]+/g, " ");
  let best;
  for (const { segment } of Array.from(sentences.segment(clean)).slice(0, 5)) {
    const candidate = subject(segment);
    if (candidate && (!best || candidate.score > best.score)) best = candidate;
  }
  const text =
    best?.text || (prompt.includes("```") ? "Code discussion" : "Conversation");
  const file = files[0]?.split(/[\\/]/).pop();
  if (
    file &&
    /^(?:summari[sz]e|review|explain|analy[sz]e|check|translate)(?: this| these| attached)?(?: files?| documents?| attachments?)?$/i.test(
      text,
    )
  )
    return compact(
      text.split(" ")[0] +
        " " +
        file +
        (files.length > 1 ? " +" + (files.length - 1) : ""),
    );
  return compact(text);
}
