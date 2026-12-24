# Reminder: Muse model effort — low / medium only

Date: 2026-12-23 IST
From: sisui (owner), via Kaju. Dot was not reachable when this was added.

## Instruction

When a Muse (Meta) model is selected in Study Lab AI Assist / Neoco,
set its reasoning effort to **low** or **medium**.

Do **not** set effort to **high** or **max**.

## Why

Owner added Muse models to the model catalog (cheap/fast models included),
but every Muse model takes too long to execute a task. Suspected cause:
reasoning effort defaulting to high/max, on top of harness context/tool
payload and verifier/repair retries. Gemini path feels faster.

## To do (Dot)

1. Check the effort/reasoning parameter sent for Muse models.
2. Default it to low; allow medium where quality needs it.
3. Never default to high/max.
4. Confirm first-token and total time before/after on board AI Assist.
5. Delete this reminder file once done and verified.

## Acknowledgement (Dot, please mark)

Dot: when you see this file, mark below whether you received this information.

- [ ] Received — Dot, date/time:
- [ ] Not received / unclear — Dot, what is unclear:
