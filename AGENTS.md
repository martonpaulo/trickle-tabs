# Project Working Agreements

## Project identity and policy

- Display name: `Trickle Tabs`
- Code name: `TrickleTabs`
- Slug: `trickle-tabs`
- Identifier name: `trickletabs`
- Benefit-first description: Keeps Brave fast when you open many tabs: background tabs show their title and icon, but load only when you open them.
- Repository: `martonpaulo/trickle-tabs` (private)
- Public identifiers: extension name `Trickle Tabs` in `src/manifest.json`; storage keys prefixed `trickle-tabs.`. No store listing, so no store ID; Brave derives the unpacked extension ID from the folder path.
- Landing page: <https://trickletabs.martonpaulo.com/> (custom domain in `site/CNAME`), published from `site/` by `.github/workflows/deploy.yml` after `Validate` passes on `main`. The repository stays private, so the page states only what it shows and links nowhere into the repository; while there is no distribution channel it says the extension is not published and has no download button (Decided on #16). Its pages are written by hand in the frame of the shared site library (`styles/main.css` and `scripts/main.js` copied unchanged from Workbench), because the library's hero always prints a download button.
- License: `MIT`
- Copyright: 2026 Marton Paulo
- Development language: English.
- Product copy: English only. No localization: the one user reads English, and `_locales` would add files for no reader.
- Branch policy: `main` only. Every change is committed directly to `main`; no branches or pull requests unless the owner asks for one.
- Commit policy: automatic. Commit each completed change after `make validate` passes, one Conventional Commit per concern (owner request, 2026-10-01).
- Push policy: automatic. Push to `origin main` after each commit (owner request, 2026-10-01).
- Product versioning: SemVer in the `version` field of `src/manifest.json`, starting at `0.1.0`. It changes only when the owner explicitly asks for a release, through `project-release`; an ordinary commit never changes it. Each release is an annotated tag `v<version>` on `main`, pushed with its commit; there is no CHANGELOG and no GitHub Release while the repository is private and has no distribution channel (decided 2026-10-01, release 0.1.0).
- Merge policy: merge commits only, every commit of the branch preserved. Never squash.
- Commit subject: a commit made for an issue ends with `(#<issue number>)`.
- Delete branches after merge: enabled.
- Default-branch protection: none, because every change goes directly to `main`.
- Secret scanning and push protection: unavailable for this private repository on the current GitHub plan (`security_and_analysis` reads `null`); the publishing gate in `skd-github-publishing-conventions` still applies.
- Release, signing, and secret-storage policy: Not applicable. There is no distribution channel: the owner loads `src/` in Brave as an unpacked extension. No signing and no secrets.
- Skills baseline revision: `1cee2363dbecf197f915595bded3021b732cb8a8`
- Skills baseline applied: `2026-10-01`

Change an established identifier, license, visibility, branch, versioning, localization, landing-page or release policy only through an explicit task describing the migration and its effects.

## Instruction hierarchy and sources of truth

- Follow the direct task, the most specific scoped instructions, this file, then general agreements. Read applicable instructions before editing.
- Code is evidence of current behavior, `AGENTS.md` is normative for process, and an approved specification for desired behavior. Expose divergence among them; never resolve it silently.
- When two sources disagree (issues, comments, this file, the agent's memory, the owner's current instruction), a newer trusted statement is the recommended side, never the decided one. Ask the owner before acting on either side and record the answer in the newer issue; `skd-agent-context-validation` owns the precedence.
- Keep one canonical source per rule; other documents link to it.
- Do not turn analysis, research, or a read-only audit into implementation without authorization.
- The owner calls `issue-*` and `project-*` skills by name; `skd-*` skills are internal: offer one in plain words, never by name.
- Be direct and evidence-based: state assumptions, risks, tradeoffs, blockers. Ask only about a material decision you cannot discover safely; otherwise make explicit, reversible assumptions.
- Give concise progress updates during long-running work.

## Long-running operations

For any command, process, browser action, integration, or delegated task likely to run long:

- Use the client's bounded yield, timeout, or status mechanism and wait for an observable
  condition instead of an arbitrary sleep.
- Keep the user informed at least once per minute when the client supports progress commentary.
- Distinguish slow but progressing work from a stall using new output, state changes, resource
  activity, the known duration of the current phase, or a tool-reported deadline. Elapsed time
  alone is not evidence of a stall.
- Inspect the current output and state before interrupting, retrying, or changing approach.
- Interrupt only when there is evidence of no useful progress, a deadline has expired, or the
  continued cost or risk is no longer justified.
- After an interruption, explain what state or output was preserved, diagnose the likely cause,
  and choose a narrower retry, a different tool, a smaller unit of work, or an explicit blocker.
- Never rerun the same unchanged failure, and do not add a polling service, background job, timer,
  or other infrastructure merely to satisfy this rule.
- Keep termination thresholds task-specific. Workflow-specific wait tools and user-input
  boundaries remain authoritative.

## Product and commands

- The product definition is [`docs/product.md`](docs/product.md). Read it before adding a capability.
- The extension is the `src/` folder; Brave loads it as an unpacked extension, so it must work with no build step.
- `make validate` runs every check: `make check` (syntax and manifest) and `make test` (the browser test in a headless Brave with a temporary profile). `BROWSER_PATH` selects another Chromium browser.
- After a change to `src/`, reload the extension in `brave://extensions` before observing it in the owner's browser.

## Agent skill paths

- Product definition: `docs/product.md`, with its `## Decision index`
- Research notes: `docs/research/` (create only when persisting research)
- References and inspirations: `docs/references.md` (create only when there is a real reference to record)
- Handoffs: `.scratch/handoffs/`
- Prototypes: `.scratch/prototypes/`

## Recorded patterns

- **Native first.** Use a Brave or Chromium capability before building one (owner request, 2026-10-01).
- **Discard, never a placeholder page.** A waiting tab is discarded with `chrome.tabs.discard`. Discarding returns the tab with a new ID; track the returned ID, never the old one.
- **Hold a new tab at creation.** Discard a new background tab in `onCreated` when its `pendingUrl` is known, and keep the URL in the queue: the discarded tab has no history entry, so the extension loads it with `tabs.update` (preview, or activation before its turn). A tab without a known URL waits for its first `loading` update.
- **State survives the worker.** Queue state lives in `chrome.storage.session`; the `trickle-tabs.sweep` alarm repairs work a stopped service worker left.
- **Storage keys** start with `trickle-tabs.`.
- **Browser tests** use `tests/support/browser.mjs`: headless, a temporary profile, the Chrome DevTools Protocol, and a local site from `tests/support/server.mjs`. Never the owner's profile.

## Before editing

1. Check applicable instructions, Git status, and the current branch.
2. Search for the behavior, callers, tests, contracts, and nearby patterns; read only the chunks the change needs.
3. Distinguish verified facts, reasonable inferences, and unknowns, and define the source of truth before changing data or state.
4. When the project records an upstream or reference project, consult it before planning. When
   this project solves the problem differently, document the divergence and its reason.
5. Make a short plan only for complex, risky, ambiguous, or multi-file work.

## Scope, reuse, and implementation

- Keep changes scoped to the requested result: no unrelated cleanup, redesign, dependency updates, broad refactors, or future work. Preserve behavior outside the task and unrelated or uncommitted user changes.
- Reuse existing code, tokens, configuration, tests, and platform capabilities before creating new ones.
- Follow the patterns this project already repeats. When a change would break a recorded pattern or establish a new one, stop and ask first, naming the existing pattern, the proposed one, and why the existing one does not fit. Deviating is allowed; deviating silently is not.
- Prefer the smallest correct, readable, reversible solution that is cheap to operate.
- Keep one owner and one source of truth for each business rule, state, default, and copy value, outside presentation and adapter layers. Derive values instead of storing synchronized copies; model invalid states explicitly.
- Add no dependency, service, layer, cache, timer, polling or background job without a current requirement and an owner.
- Deliver large changes in reviewable, executable increments. Implement errors, states, accessibility, and tests with the behavior.

## Data, security, and destructive operations

- Distinguish canonical data, reconstructible cache, transient state, and preferences. Persist or synchronize only data that must survive or cross devices; a cache never becomes a source of truth.
- Use stable application-owned identifiers, and validate data at input and persistence boundaries.
- Change a relational schema only through an explicit, tested, versioned migration, never manually in production. Use transactions or atomic writes when partial failure could leave inconsistent state.
- Request only necessary permissions and scopes. Keep credentials, keys, signing material, personal data, and sensitive payloads out of the repository and logs.
- Use structured subprocess arguments and validate destinations, redirects, and untrusted inputs.
- Resolve an exact target before deletion, overwrite, interruption, or another hard-to-recover action. A clear request authorizes its exact resolved operation; ask again when the target is ambiguous, loss is difficult to recover, or effects exceed the named scope.
- Prefer recoverable deletion. Never force-push or perform broad cleanup without explicit authorization.

## Product interface and accessibility

- Prefer native platform components and established patterns; custom UI must provide clear product value.
- Before creating or changing an interface, a style, or a visual asset, name what the product should communicate and how it should feel to the person using it, from the product definition and brand decisions, and judge visual and copy choices by that intent. When none is recorded, state the one you infer and ask before a consequential visual change.
- Define the layout and the loading, empty, error, disabled, and destructive states that apply. Include keyboard navigation, focus, screen-reader labels, scalable text, contrast, reduced motion, and non-color status cues in the same change.
- Accessibility evidence is automated. Manual screen-reader passes are not run; the owner accepted that gap in `docs/product.md` under `## Accepted evidence gaps` (martonpaulo/skill-deck#266), so a missing pass never blocks completion.
- Keep visible copy centralized and localized. Keep expensive work out of render paths and hot loops. Measure before claiming a performance problem.

## Code, comments, and documentation

- Write code, comments, commits, filenames, tests, configuration, and developer documentation in English; product copy follows the localization strategy. Write human-facing English in plain international English that non-native readers understand: precise verbs, no idioms, short sentences.
- Follow the existing formatter, linter, naming, layout, and architecture. Prefer clear types and simple control flow.
- Comment non-obvious constraints, linking official documentation when a workaround must stay visible.
- Update the smallest canonical documentation section when a durable contract changes; never create empty documentation.
- Record a consequential decision in the canonical document that owns the rule, with the deciding
  issue cited beside it as `Decided on #N`. No issue, wiki page or long-lived comment serves as a
  decision register. Index those decisions in a `## Decision index` section of the product definition, one row each, pointing to the rule.
- README: the recorded `Display name` is the H1. Links to the live project are allowed. The rest
  follows the `project-setup` skill's `references/public-surface-style.md`.
- Every fenced code block you create or materially edit has an explicit language identifier.
- Preserve third-party licenses and notices in `NOTICE.md`. Maintain `CHANGELOG.md` when the project has public releases.

## Durable project learning

At wrap-up, propose recording a learning only when it is verified, specific to this project, likely
to recur, and not already recorded, as the `project-setup` skill's `references/durable-learning.md`
defines. A command that failed twice for the same cause qualifies: record the cause and working form.

## Output shape

Shape every message so it can be acted on at once, including by a reader with ADHD. Adapted from
[ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) (MIT, Ayoub Ghriss).

1. **Lead with the next action.** A command, path or snippet comes first; prose follows, if at all.
2. **Number multi-step work.** One bounded action per step, the fewest steps that work.
3. **End with one concrete next action** doable in under two minutes, when anything is left open.
4. **Suppress tangents.** Finish the first thing; offer the second as a separate question.
5. **Restate the state every turn**: what is done and what is next.
6. **Give time estimates in concrete units**, never "some work".
7. **Make completed work visible**: what now works and how to see it.
8. **State errors plainly**: the cause, then the fix.
9. **Keep lists short**: grouped, most relevant first, at most five per group, none dropped.
10. **No preamble, no recap, no closing pleasantries.**

The shape gives way for an explanation the user asks for, before a destructive action (confirm
first), after repeated failures (name the doubtful assumption, ask one question), for real
ambiguity or options (one question; two to four ranked options), and for a required format such
as an attention card, an execution plan, a completion report, or machine-read output.

## User attention cards

When the user must notice and respond to a proposed follow-up, a material choice, a permission
boundary, or a blocker, use exactly one of the four attention cards below. Their templates and
full rules are in the `skd-grilling` skill's `references/attention-cards.md`. Never hide one inside a
general summary, ordinary bullet list, or vague "human review" note.

Render every visible heading, field label, explanation, option, recommendation, and reply token in
the language already used with the user. Follow a later explicit change of language.
Surround every card with a Markdown horizontal rule: a standalone `---` before its heading and
another after its final response line. The emoji supplements the descriptive heading and never
replaces it. Use one card per request, ending with an exact reply format.

A card alone ends the turn without asking: also ask through the client's structured-question
tool when it has one (`AskUserQuestion` in Claude Code). When several
decisions are pending and the client can publish interactive HTML, the decision page that
`skd-grilling` defines asks them instead.

- **Proposed issue**: an evidence-backed improvement outside the accepted scope, not already
  tracked. The card proposes backlog capture; it never authorizes creating or publishing the issue.
- **Decision needed**: materially different outcomes. Show options and tradeoffs, recommend one.
- **Approval needed**: one preferred action across a permission, publication, destructive, cost,
  privacy, or external boundary. Name the exact target, expected change, risk, reversibility, and recovery path.
- **Action needed**: work blocked by one user action. State what is blocked, why the agent cannot continue, the smallest unblocking action, and the observable condition for resumption.

## Configuration and repository hygiene

- Ignore secrets, local environments, logs, caches, and build output. Keep `.env.example` with every variable and a safe placeholder, and secrets only in the platform's secure store.
- Add CI, dependency updates, release workflows, and signing only when distribution or risk requires them.
- Workflows are `validate.yml` (`Validate`), `deploy.yml` (`Deploy`, started by Validate through `workflow_run`) and `release.yml` (`Release`); any other is a recorded exception. A Node repository's `validate` script runs exactly what CI runs. Do not add an image-optimisation bot.
- The agent rules live in `AGENTS.md`, the one real file, at most 24,000 bytes (the most Antigravity CLI loads); `CLAUDE.md` is a symlink to it. Do not create `GEMINI.md`, `.gemini/rules/agents.md`, or any other alias, and never commit `.claude/settings.local.json`.
- Change the repository `homepage` only as the `project-setup` skill's `references/github-settings.md` describes.

## Tests and validation

- Add or update focused tests for changed behavior, regressions, persistence, migrations, security, and critical accessibility, at stable seams.
- A behavioral bug fix includes a regression test proven to fail without the fix: run it against the unfixed code and see it fail before committing.
- Run the smallest relevant check while iterating. Before each commit, run the full suite and repository validation when the full suite takes about 90 seconds or less; otherwise run the suites that cover a change or list its directory, let CI run the full suite, read its result before reporting done, and require zero failures and zero warnings. Use a real integration only when local tests cannot prove the contract.
- When a change alters behavior, run the real application with its native diagnostics and observe the changed behavior. Green tests are not seeing it run.
- Never claim a check passed unless it ran. Report skips, blockers, residual risk, what was verified manually, and what remains unverified.
- A piped check reports the last command's status: `npm run lint | tail -3` exits 0 when lint fails. Run a gating check unpiped or with `set -o pipefail`. A check whose exit code you did not observe has not run.
- Local browser tests (Playwright or similar) run one project and the targeted tests while iterating (`--project=<name> -g "<pattern>"`), always pass `--workers=1`, and do not launch one while the 1-minute load average is above 8; run the full browser suite only as the final step before commit. They apply to local runs, not to CI on dedicated runners.

## Artifacts and processes

- Temporary is the default; retention is an explicit exception. Remove only temporary files the current task created, keeping deliverables and failure evidence, never pre-existing artifacts, fixtures, baselines, or logs, and never version caches, logs, coverage, or build output.
- Before ending the turn, stop every server, watcher, browser, simulator, container, worker, and other process the session started. Do not stop the user's pre-existing processes.

## Git and releases

- Follow the recorded branch, commit, push, and version policies. Check status and branch before editing and before the final report; leave unrelated changes untouched.
- Use English Conventional Commits, one per concern, ending with the issue number, never the pull request's: `feat: add the export button (#54)`.
- Merge with every commit: `gh pr merge <number> --merge --delete-branch`. Never squash.
- Read the exact payload before a commit, push, published text, or release upload. Stop on a
  credential, key, signing material, or sensitive personal value, never print it, and refuse a
  plaintext secret even on request. A published value is revoked or rotated; deleting it does not
  unpublish it. `skd-github-publishing-conventions` owns the gate.
- Never force-push. If commit or push fails, report the exact failure.
- Close an issue resolved as `completed` only with one signed closing comment on the issue that names the resolving commit, what was verified (checks, tests, manual runs), and what was not verified.
- Release or change a version only when the task and recorded policy authorize it, through `project-release`.

## Completion report

Lead with the outcome, in the output shape above, and include:

- what changed and why, and the files touched;
- validation commands and results, with warnings, skips, and remaining risks;
- what running the application verified, and what remains unverified;
- each issue closed, with the resolving commit its closing comment names;
- temporary artifacts kept or removed, commit, branch, push, and worktree status.
