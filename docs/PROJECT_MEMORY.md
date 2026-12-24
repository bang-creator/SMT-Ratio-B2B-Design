# SMT Ratio project memory

Durable user decisions only. Current requests take priority. Check live Git state with `python3 scripts/router_flow.py status`. Use AGENTS.md for routing and the design guides for full rules.

## Workflow
- Short Vietnamese updates. Keep UI in English. The user approves new UX before implementation. Preserve reviewed changes, including uncommitted work. Never commit or push without an explicit request.
- UI prototype for developer handoff. From BA documents retain only goals, visible data, user flows and meaningful states or exceptions. Discard BA design prescriptions and technical detail. Use mock state and only enough logic to demo the interaction.
- HARD STOP at reviewable UI. “Sync”, “continue” and “audit” mean visible UX and mock states only. Never build, debug or test business rules, calculations, exclusion logic, validation, backend, integrations or persistence unless explicitly requested. Flag developer issues briefly. No E2E, edge-case suites or repeated screenshots. Run mandatory DS checks once per UI batch. For docs/routing only check the changed files.
- One 9Router call maximum per approved task by default. Sol 6.1 routine, Astra 6.3 complex. No auto-review, retry, repair, fallbacks or extra delegation. Stop on failure and report. Personal keeps context short. No model call for workflow housekeeping. Preview only on 4173.
- For new or unclear UX, check 3–5 relevant products on Mobbin when available. Reuse prior decisions. Report unavailable search honestly. Limit visual review to changed screens.

## Ratio Config
- Reuse Rule Management as Ratio Config. Two tabs, Accident scenarios and Adjustments. Hide AI Quality and Reference here. Manage exclusion groups inside Adjustments. Use Adjustment for the Step 3 concept.
- Confirm group deletion without a reason. Members become independent and keep their enabled state. Disabling a scenario or adjustment and deleting an adjustment require a reason. Keep at least one scenario enabled.

## Prototype behavior
- The prototype stays permissive for entry and uploads. Only add gates the user explicitly requests.

## Workbench
- Step 1 defaults to Matched accident cases. Facts are separate cards with timestamps below the left text and thumbnails on the right. Timestamp seeks the timeline. Thumbnail opens a preview.
- Clarify now and Re-analyse open different tabs of one sheet. Use plain success checks, numbered questions with 32px gaps, deselectable choices and Cancel plus Re-analyse. Keep multiple contexts. Return to the composer after saving.
- Step 2 uses Accident and Party statements. Confirm every conflict and every open override before Negotiation. Reuse one empty/populated statement flow.
- Preserve Draft and Confirmed behavior. Step 4 shares the KNIA scenario component with Step 1. Preserve intentional hero spacing and report preview.
- Use 12/16/32px spacing for related items, tab content and groups. Preserve Case ID at 12px/400 and approved split-view table widths. Purple/yellow denotes catalog ratios, blue/gray denotes case parties.
- Keep the fullscreen player viewport-wide immediately, including during transitions. Preserve exit button and Escape.

## Exceptions
- Preserve TASTE.md exceptions and the 12 intentional Bucket 2 variants. Do not consolidate without approval.
- Keep this file short. Replace superseded decisions in place after explicit user feedback. Never store credentials, private case details, raw chats, transient test results or worker suggestions here.
