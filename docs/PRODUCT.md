# Product principles

Read this before you add, change or cut a feature. It says how to decide. What is shipped, planned or refused is in [design/scope.md](design/scope.md), and the reasoning behind single decisions is in [DECISIONS.md](DECISIONS.md).

## What it is for

People like to give feedback but rarely know what a developer needs. FeedbackKit asks for the missing detail while the visitor is still on the page and delivers a structured report to a place the operator owns. The work after that belongs to the operator's tracker.

| Who | What they need |
|---|---|
| Visitor | Say it once, in their own words, without an account |
| Operator | Run it themselves, decide where reports go, see whether delivery worked |
| Developer or coding agent | A report they can act on without asking back |

## Principles

1. No report is lost. If the AI model, the database or GitHub fails, the report is still created or stored for a retry. The visitor sees a confirmation only after the report is stored or delivered.
2. Free text first, then at most one question. The visitor writes, and FeedbackKit asks one follow-up if required details are missing. The visitor can always send without answering. Longer forms and open-ended chat were both rejected (ADR-012).
3. AI is optional. Every flow works without a model. With one, a report costs at most two calls, and both count against the project's daily budget.
4. The operator owns everything. They can run it on Cloudflare or on their own Linux server. No hosted account, mail provider or external identity is required.
5. Collect little and say what is sent. No session replay, no keystroke tracking, no persistent visitor IDs. The widget lists what goes out before the visitor sends it.
6. GitHub owns GitHub tickets. FeedbackKit links to an issue and never mirrors its status, comments or assignees. The local inbox keeps three states: open, done, dismissed.
7. Operators never edit the code. Their values live in settings, secrets or build variables. The snippet has two attributes, `src` and `data-project`, and settings changes need no new snippet.
8. Both runtimes behave the same. A difference between Cloudflare and the Node server is a bug or an entry in the parity table of [SELF_HOSTING.md](SELF_HOSTING.md).
9. Claims need proof. The documentation states what a test or a real run showed. Everything else is marked as planned or untested ([claims](design/claims.md)).

## When principles conflict

Keeping the report wins over making it complete. Privacy wins over debugging detail. A simple flow for the visitor wins over another option for the operator.

## Before you build a feature

- Which of the three people above does it help, and at which step?
- Is it on the list of [things FeedbackKit does not do](design/scope.md#what-feedbackkit-does-not-do)? If so, stop and open a `decision` issue.
- Does it still work with AI switched off, and on both runtimes?
- Does it send, store or log anything new about a visitor? If so, update [SECURITY.md](SECURITY.md) in the same pull request.
