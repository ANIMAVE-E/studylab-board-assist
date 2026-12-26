# Self-heal (web board)
Loop: board error -> live log (/api/log) -> diagnose (scripts/self-heal.mjs)
-> fix on branch -> regression vs baseline (5 known fails) -> merge main
only if no new failures -> Worker auto-redeploys -> verify live.
Rollback: git revert <merge-sha>, push main.
GitHub Actions self-heal runs every 6h + manual dispatch with error log.
No Assist guardrails; this is dev pipeline only.
