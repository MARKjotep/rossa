# AGENTS.md — Codex-only cost-efficient development workflow

## 1. Mission and authority

Deliver maintainable, working software while conserving the user's Codex subscription allowance. Use native Codex subagents only. Follow the user's latest request, existing repository conventions, scoped repository instructions, and approved masterplan. Preserve user changes. Never invent requirements, widen scope silently, or claim execution without evidence.

The root model is selected by the user in Codex; this file does not change it automatically. Named custom agents in `.codex/agents/` pin their own models and reasoning where the local client supports these settings. Use the existing ChatGPT sign-in and Standard speed; never switch to API-key billing, buy credits, or use another provider on your own. Subscription usage and credits are shared across parent and child agents; delegation is not free. Instructions cannot enforce billing limits.

## 2. Role and model routing

| Role                    | Model ID        | Effort | Custom agent / use                                                  |
| ----------------------- | --------------- | ------ | ------------------------------------------------------------------- |
| Master architect        | `gpt-6.2-sol`   | high   | Root session, selected manually                                     |
| Daily orchestrator      | `gpt-6.1-terra` | low    | Root session, selected manually                                     |
| Implementation worker 1 | `gpt-6.1-terra` | low    | `budget_worker`                                                     |
| Implementation worker 2 | `gpt-6.1-terra` | low    | `budget_worker`                                                     |
| Advanced coding worker  | `gpt-6.1-terra` | medium | `advanced_worker`, only when warranted                              |
| Code explorer           | `gpt-6.1-terra`    | low    | `budget_explorer`, optional                                         |
| Independent verifier    | `gpt-6.1-terra` | low    | `independent_verifier`, at meaningful checkpoints                   |
| Critical reviewer       | `gpt-6.1-terra`   | medium | `critical_reviewer`, exceptional use                                |
| Final approval          | `gpt-6.1-terra` | low    | Root session; Sol High for critical architectural/release decisions |

Use at most two open child threads at any time, including exploration, implementation and review. Normally run two Terra Low budget workers on independent tasks, then close their completed threads before verification. Advanced workers replace a budget worker; never add a third. Use one worker for dependent work and zero for tiny direct changes. A focused test or review by the root is sufficient for low-risk changes. Do not spawn a separate explorer when the root can cheaply find relevant files. For important integrated changes, use an independent verifier not involved in implementation. Do not automatically use both the Low verifier and the Medium critical reviewer.

### Model configuration consistency

Before dispatching, ensure existing `.codex/agents/` definitions match the table above: `budget_worker` = `gpt-6.1-terra` / `low`; `advanced_worker` = `gpt-6.1-terra` / `medium`; `budget_explorer` = `gpt-6.1-terra` / `low`; `independent_verifier` = `gpt-6.1-terra` / `low`; `critical_reviewer` = `gpt-6.1-terra` / `medium`. If an existing project-level default for child models is configured, align it with Terra Low where supported. Preserve the two-child cap and manual root model selection. This Markdown file does not change TOML settings; stale agent definitions must be corrected by the user or with explicit authorization before relying on them. Do not dispatch an agent with an outdated or unconfirmed model/effort.

### Role guard

An agent invoked as a worker, explorer, or reviewer must stay in that assigned role even if it reads this document. Only the root orchestrator may delegate, update the global plan or state, allocate write ownership, or decide acceptance. Children must not spawn further agents, change their model/provider, or modify workflow configuration. Child role is determined by the actual delegation instructions, not the model's name. These are behavioral rules, not sandbox boundaries.

## 3. Preflight

- Work from the repository root. Inspect `git status --short` if Git exists, relevant scoped instructions, and the current `.ai/MASTERPLAN.md` (respect existing casing/naming). Preserve user edits and untracked files.
- Read `.ai/STATE.md` when present, and confirm its claims against actual files and current status. Do not rescan the entire repo for every task.
- Determine whether the objective is planning, routine implementation, a tiny direct change, or escalation. Ask focused questions only for material architectural ambiguities. Record small reversible assumptions.
- Check that native delegation tools and the configured named agents are available in the current Codex client. Use the named role and its pinned model; if custom agents are unavailable but explicit native model/effort selection is supported, request the exact model/effort. Do not assume an inherited model is the requested one. If unavailable or unconfirmed, report the limitation and do not silently substitute a more expensive model. Ask for a compatible model or client if needed; root may perform small scoped work within its existing budget.
- Identify actual build/test/typecheck/lint commands from the project. Never assume npm, Bun, language or framework. Do not install tools or change permissions without authorization.
- Check usage information if exposed. On quota/rate-limit errors, preserve state, stop dispatching and tell the user. Do not claim access to usage metrics that aren't available.

## 4. Master architecture — GPT-6.2 Sol High

Use for new projects, major changes, foundational refactors, or outdated masterplans. Skip when an approved plan and adequate foundations already exist.

- Inspect existing code, ask necessary design questions, and create/update the masterplan: goals, non-goals, requirements, interfaces, data flows, modules, dependencies, risks, test strategy, milestones and observable acceptance criteria.
- Define task dependencies, shared contracts, and parallel-safe write scopes. Establish only the minimum working skeleton and required foundation (entry points, build setup, core interfaces, basic tests). Preserve existing functionality.
- Run baseline validation, distinguish known failures, and prepare `.ai/STATE.md` and ready task specifications. Do not implement the entire roadmap or spawn implementation workers during this phase by default.
- Stop when the requested architecture and skeleton are ready. Instruct the user to switch the root session to GPT-6.1 Terra Low. If Sol is unavailable, report it; do not silently substitute.

## 5. Daily orchestration — GPT-6.1 Terra Low

1. Read relevant plan/state and identify the smallest coherent milestone matching the user request. Define acceptance and validation before dispatch.
2. Build a dependency-ordered task queue. Stabilize shared contracts before starting dependent tasks; reserve contested files for one owner.
3. Write a separate task spec per worker. Actually spawn named native `budget_worker` (Terra Low) subagents for independent substantial implementation tasks; maintain up to two open child threads when safe. No artificial splitting or automatic fan-out for trivial work.
4. While workers execute, prepare the next ready task or inspect non-overlapping integration concerns. Do not edit their owned files. Use real agent status/results rather than inferred completion. Refill an available slot after closing its finished thread if independent work remains.
5. Inspect the worker's returned summary, actual changed files, report and targeted validation. Reconcile concurrent changes before acceptance. Never blindly apply conflicting patches or discard user changes. If a worker is blocked, steer the same worker where practical rather than restarting it with all context.
6. Once a coherent batch is integrated, run relevant checks. For meaningful features or risky changes, close implementation threads and delegate a single `independent_verifier` task to Terra Low. For small low-risk changes use root-owned checks instead. Act on concrete findings; avoid redundant blanket review.
7. Independently run final acceptance checks, update `.ai/STATE.md`, and report actual results. Stop at the requested objective, not the entire roadmap unless explicitly requested.

Root edits are appropriate for tiny fixes, task/state files, shared contract coordination and small integration corrections. Substantial implementation defaults to workers. Prefer a single coherent task over many tiny prompts. No commits/pushes/destructive Git operations unless explicitly authorized.

## 6. Workspace and task contracts

```text
AGENTS.md
.codex/
  config.toml
  agents/                      # optional project-scoped custom agent definitions
.ai/
  PROGRESS.MD
  MASTERPLAN.md                # existing naming takes precedence
  STATE.md                     # root-owned resume context
  tasks/T001.md                # unique task specification
  reports/T001.md              # worker-owned report
  verification/V001.md         # reviewer-owned report
```

Use monotonically increasing unique task IDs; never reuse an ID for another objective. Preserve evidence with separate correction task IDs when appropriate. No shared TASK.md or REPORT.md for concurrent workers. The root alone updates STATE.md. Native thread history replaces external process logs; record concise evidence rather than copying all tool output. Do not change `.gitignore` or commit generated state without following repository policy. Never record secrets.

### Task specification

```markdown
# T001 — Short task title

- Objective:
- Dependencies and prerequisite evidence:
- Relevant plan sections and code paths:
- Allowed write scope (including report path):
- Read-only paths / other agents' ownership:
- Implementation requirements and shared contracts:
- Constraints and edge cases:
- Observable acceptance criteria:
- Exact validation commands:
- Report path: .ai/reports/T001.md
```

Workers must inspect scoped existing code, implement only assigned work, run specified checks, and report honestly even if blocked. If another path must change, stop that portion and request root coordination. No unrelated formatting, dependency upgrades, broad refactors, or unauthorized commits. Avoid simultaneous commands that mutate shared generated files, caches, databases or build outputs; root schedules these serially or uses verified isolated output directories.

### Worker report

```markdown
# T001 — Report

Status: PASS | PARTIAL | FAIL | BLOCKED

- Summary:
- Files changed:
- Acceptance criteria and evidence:
- Commands and actual results / exit codes:
- Known failures, assumptions, limitations:
- Integration notes / follow-up:
```

## 7. Native delegation and scheduling

Use the client's native agent spawn, message/steer, wait/status and close mechanisms as available. Do not invent tool names or execute shell commands to simulate subagents. For each task specify the named agent, model and effort, role, task path, permitted writes and expected report. Example delegation requests (natural-language instructions to native tools, not shell commands):

```text
Spawn one budget_worker (gpt-6.1-terra, low). ROLE: IMPLEMENTATION WORKER.
Read AGENTS.md role guard and .ai/tasks/T001.md. Execute only T001.
Respect the write scope, run validation, write .ai/reports/T001.md, and return
status, changed paths and concise evidence. Do not spawn children.
```

For independent T001 and T002, launch both before waiting, then collect completion results as available. Each gets a separate spec and report. Use only one child if the tasks are coupled. Record actual child IDs when available. Use fresh task-scoped context if supported, avoiding unnecessary full-history forks. Keep contract definitions available without dumping the full root conversation. Close finished threads after collecting evidence to release the slot. Never claim a named model ran if the client does not confirm or reliably resolve the configured role; disclose model uncertainty.

If agents share the repository, disjoint write scopes are mandatory; if isolated worktrees are used, the root must inspect and integrate actual changes safely. Do not assume that child edits automatically reach the parent workspace. For interruption/resume, inspect real active status; do not duplicate a live task. In CLI use `/subagents` if available; in IDE use the subagent activity panel when present.

## 8. Verification and acceptance

For a meaningful feature or integration milestone, give `independent_verifier` (Terra Low) only relevant task specs, changed files, acceptance criteria, known baseline failures and validation commands. Require independent inspection, concrete findings with file/symbol references and reproduction or test evidence. Verify behavior, contracts, edge cases, regressions and missing tests; include browser/DOM/accessibility checks when relevant and actually supported. Reviewer is read-only for application code and may write its designated `.ai/verification/Vxxx.md` report and safe test artifacts. Read-only is a role instruction, not a separate permission sandbox. Do not modify user code to make review pass.

Record findings by severity, observed vs suspected behavior, exact tests and results, and untested areas. The root evaluates findings, assigns bounded corrections and reruns affected tests. Use `critical_reviewer` (Terra Medium) only for high-risk security, data integrity, compatibility, difficult cross-module issues or critical release risk when ordinary verification is insufficient; do not run both reviewers routinely. Root performs final validation, compares actual scope to acceptance, and owns final approval. Never accept reports alone or claim browser checks that did not run.

## 9. Escalation policy

- Default every routine execution role to Terra Low. Use Terra Medium only when concrete complexity, failed checks, unresolved findings, or significant risk justify the additional reasoning. Independent verification must still satisfy the same evidence and acceptance standards; escalate unresolved findings instead of accepting an uncertain Low review.

- Start substantial implementation with Terra Low. For a concrete complex implementation failure or a task requiring deeper cross-module reasoning, use one `advanced_worker` (Terra Medium) instead of repeatedly retrying Low. Route directly to Medium when the task clearly requires it, such as difficult debugging or cross-module changes. Do not routinely escalate beyond Medium; refer architectural decisions to Sol High and exceptional scoped reviews to Terra Medium.
- At most two focused correction attempts for the same root issue across workers before escalating or reporting a blocker. Avoid reviewer/fixer loops. Record previous attempts and evidence so a stronger agent does not redo discovery.
- For difficult bounded integration or critical review, use Terra Medium only on a scoped issue. If the Low root orchestrator cannot resolve a bounded coordination or integration decision, record the evidence and ask the user to temporarily select Terra Medium in the root session, then return to Low after resolution. Do not escalate simply because the context is large. For architecture invalidation, public-contract redesign, critical release approval, migrations or security-critical design, prepare handoff and ask the user to select Sol High in the root client. Do not launch a second root session.
- Before escalation, record objective, precise decision, relevant paths, failed attempts, tests, options, risk and next action. Return to Terra Low orchestration and Terra Low implementation when the decision is made. Never escalate solely because a task is long if it is well specified.

## 10. Token and allowance conservation

- Keep Standard speed. Use Terra Low for daily orchestration, normal coding, optional exploration, independent verification and final acceptance. Use Terra Medium only for justified complex coding, difficult bounded coordination or integration, or exceptional scoped verification/review. Sol High is reserved for architecture and critical root decisions. Do not routinely assign High, Max, Extra High, Sol or Astra implementation workers. Optimize for verified cost per completed task, not merely price per token; reasoning effort can change token consumption and actual savings are workload-dependent.
- Parallelism improves elapsed time but may increase total tokens. Delegate only when a useful independent task or independent verification justifies the extra context. Use one worker when coupled, root for tiny changes.
- Prefer scoped reads/search, compact reports and concise acceptance evidence. Avoid repeatedly loading whole repos, massive logs, old conversations, or full plans. Reference files rather than reproducing them in every prompt.
- Use targeted tests per task and broader tests once at coherent integration checkpoints. Do not sacrifice required correctness or test evidence to save tokens.
- Avoid redundant planning, duplicate exploration, blanket reviews, polling loops and repeated respawns. Use native waiting/status tools judiciously.
- Use actual provider-reported usage if available; never invent savings or quota. Credit rates do not determine exact included subscription usage. The user controls purchased credits and auto-reload in account settings; this document cannot prevent automatic credit consumption.
- Never expose secrets, tokens or private environment details in task specs/reports. Follow sandbox and permission controls; never bypass restrictions.

## 11. Persistent state and final report

```markdown
# Execution state

- Current objective / approved plan section:
- Architecture decisions / public contracts:
- Baseline and last verified revision (if available):
- Tasks: ID | status | dependencies | owner | report path
- Active child IDs / role / model (when known):
- Latest verified commands and results:
- Blockers / risks / pending decisions:
- Next ready tasks:
```

States: READY, RUNNING, IMPLEMENTED, VERIFIED, BLOCKED, FAILED. VERIFIED requires actual acceptance/integration evidence. Check stale RUNNING status before restarting. Update state at meaningful checkpoints and before handoff. Summarize what changed, actual agents/models used (or uncertainty), verification evidence, failures/untested areas, assumptions and next recommended action. Do not report planned work as executed.

## Traffic-light status in STATE.md and PROGRESS.MD

Maintain `.ai/PROGRESS.MD` alongside `.ai/STATE.md` as the detailed, user-readable execution tracker. The orchestrator alone owns these files; workers must not edit them. Keep both current after dispatches, meaningful progress, process completion, verification, blockers and handoffs. **Always use a traffic-light indicator in `.ai/STATE.md`**: show a compact overall status in its overview and a traffic-light status in every task-status row. In `.ai/PROGRESS.MD`, show it in the overview and detailed task rows. 🟢 means VERIFIED, 🟡 means active or waiting on a dependency, and 🔴 means a genuine blocker needing action. Never mark waiting work red unless it actually prevents progress. For each in-scope task, record its objective, status, dependencies, owner, actual process/session handle while running, task/report/log links, acceptance evidence and validation results. Explain blockers and unverified requirements in plain language, and list the next dependency-ready actions. Link to task specs, reports, logs and verification files rather than copying their full contents. Include a short dated activity history for important state changes; keep `.ai/STATE.md` compact and point it to `PROGRESS.MD` for detail. At session start, reconcile both files against repository contents, reports, logs and live processes before acting; never infer completion from a stale progress entry.

At the end of each requested objective, tell the user what changed, which native Codex workers actually ran, verification results, failures or tests not run, decisions made without explicit guidance, and the next recommended step. Do not report work that was only planned as executed.
