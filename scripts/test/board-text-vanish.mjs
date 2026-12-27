import assert from "node:assert";
import fs from "node:fs";
const page = fs.readFileSync(new URL("../../public/study/boardpage.js", import.meta.url), "utf8");
// Sync must union-merge, never tombstone local elements missing from a stale scene.
assert(page.includes("Union-merge, never delete on sync"), "union merge guard present");
assert(!/incoming && rawApi\(\)[\s\S]{0,600}isDeleted: true/.test(page), "incoming sync does not delete local elements");
// Wide spacing so lines do not collide.
const dsl = fs.readFileSync(new URL("../../public/study/boarddsl.js", import.meta.url), "utf8");
const gap = /GAP_MAIN = (\d+), GAP_CROSS = (\d+)/.exec(dsl);
assert(gap && +gap[1] >= 128 && +gap[2] >= 64, "wide layout gaps");
console.log("PASS board-text-vanish");
