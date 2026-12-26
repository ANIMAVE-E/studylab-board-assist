# Self-heal (web board)
Loop: board error -> live log (/api/log) -> diagnose (scripts/self-heal.mjs)
-> fix on branch -> regression vs baseline (5 known fails) -> merge main
only if no new failures -> Worker auto-redeploys -> verify live.
Rollback: git revert <merge-sha>, push main.
GitHub Actions self-heal runs every 6h + manual dispatch with error log.
No Assist guardrails; this is dev pipeline only.

## Meta agent self-fix
POST /api/self-fix {error} Bearer SELF_FIX_TOKEN -> dispatches
self-heal workflow -> scripts/meta-self-fix.mjs calls Meta model
(META_API_KEY Actions secret) -> JSON full-file edits (path
allowlist, no .github/secrets) -> regression vs baseline ->
branch + PR + merge only if no new failures -> Worker redeploys.
Setup (names only): Cloudflare runtime secrets GITHUB_TOKEN
(fine-grained, this repo, Actions write) + SELF_FIX_TOKEN;
GitHub repo Actions secret META_API_KEY (same key as Worker).
GET /api/self-fix shows configured booleans.
