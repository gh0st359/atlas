import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionTitle } from "../src/title.js";

test("titles select a task and keep meaningful names", () => {
  assert.equal(
    sessionTitle(
      "Hi Atlas! I am working on the website. Could you please help me fix the Safari login redirect? Send me an update.",
    ),
    "Fix Safari login redirect",
  );
  assert.equal(
    sessionTitle("I’d like you to draft a cover letter for NASA."),
    "Draft cover letter for NASA",
  );
  assert.equal(
    sessionTitle("Hey, could you please summarize this?", [
      "docs/Proposal.pdf",
    ]),
    "Summarize Proposal.pdf",
  );
  assert.equal(sessionTitle("piped input"), "piped input");
  assert.equal(
    sessionTitle("東京旅行の計画を立ててください。"),
    "東京旅行の計画を立ててください",
  );
  assert.equal(
    sessionTitle(
      "In the current browser tab, compare the flights to Rome with the different departures from my spreadsheet.",
    ),
    "Compare flights to Rome",
  );
});
test("titles keep snippets and URL parameters out and truncate at grapheme boundaries", () => {
  assert.equal(
    sessionTitle("Review https://user:pass@example.org/file?token=secret"),
    "Review example.org",
  );
  assert.equal(
    sessionTitle("```js\nconsole.log('foobar')\n```"),
    "Code discussion",
  );
  assert.equal(sessionTitle("👩‍🚀".repeat(80)), "👩‍🚀".repeat(49) + "…");
});
