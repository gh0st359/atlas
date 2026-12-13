# Atlas 0.4 design notes

The following public product documentation informed the feature review. The table describes design influences and the corresponding Atlas implementation. Atlas uses its own orchestration, file history and interfaces. The review used documentation only. No source, branding or assets from these agents are bundled.

| Public reference | Capability reviewed | Atlas decision |
| --- | --- | --- |
| [Pi](https://github.com/earendil-works/pi/tree/main/packages/coding-agent) | A compact CLI with skills and extensibility | Keep everyday actions in the composer. Offer explicit skill invocation and an editable skill draft. |
| [OpenCode](https://github.com/anomalyco/opencode) | Plan and build modes, specialist agents | Use read-only investigation stages, then allow a separate editor to stage a patch. |
| [Kilo](https://github.com/Kilo-Org/kilocode) | Specialized roles, model selection and review | Choose models by stage. Review supporting evidence and run independent checks after generation. |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) | Scheduling, skill creation and parallel delegation | Save finite schedules in a workspace queue. Require review before instructions become personal skills. |
| [OpenClaw](https://github.com/openclaw/openclaw) | Session continuity and local tool integrations | Share the workspace history between CLI and desktop. Keep text search local. |
| [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) | Extensible harness and multiple interfaces | Both Atlas clients call the same workflow engine. Workflow definitions are data and cannot register executable extensions. |
| [oh-my-pi](https://github.com/can1357/oh-my-pi) | Language tooling around edits | Use a bundled TypeScript language service for reference-aware renames and diagnostic comparisons. The compiler worker has a bounded file view. |
| [Prime Agent](https://github.com/PrimeIntellect-ai/prime-agent) | Programmatic delegation and improving repeatable work | Give each stage its own history. Store the output graph, reuse completed work on resume, and exercise changes with reproducible checks. |

## Evidence to collect before making comparative claims

Measure complete tasks on held-out repositories under matching model versions, context budgets, time limits and command permissions. Include failures and retries. Report hidden test results, regressions, human interventions, cost, median latency and repeated-run variance. Compare the same base model first so that a model change cannot be mistaken for a harness gain.

The [current checks](verification.md) cover integration behavior, selected local tasks and transaction correctness. They do not establish a ranking against other agents.
