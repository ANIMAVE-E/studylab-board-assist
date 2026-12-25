#!/usr/bin/env python3
"""Official-Excalidraw reference guards for the native board.
Source-level checks (no emulator in VM): exact tokens/picks/order/gestures
from excalidraw/excalidraw @ c2afe49b must stay in the Java sources."""
import pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "app/src/main/java/in/neotech/studylab/board/nativeapp"
main = (SRC/"MainActivity.java").read_text()
board = (SRC/"BoardView.java").read_text()
model = (SRC/"Model.java").read_text()
icon = (SRC/"IconView.java").read_text()
checks = []
def chk(name, cond): checks.append((name, bool(cond)))

# Official colour tokens (css/theme.scss)
for tok in ["0xFF1B1B1F","0xFFE3E3E8","0xFF232329","0xFFE0DFFF","0xFF403E6A","0xFF4440BF","0xFFD0CCFF"]:
    chk(f"token {tok}", tok in main)
chk("canvas white/dark", "0xFF121212:0xFFFFFFFF" in board)
chk("logo text colour", "0xFF190064" in board and "0xFFE2DFFF" in board)
# Official top picks (common/colors.ts)
for tok in ["0xFFE03131","0xFF2F9E44","0xFF1971C2","0xFFF08C00",
            "0xFFFFC9C9","0xFFB2F2BB","0xFFA5D8FF","0xFFFFEC99","0xFFFFDF6B"]:
    chk(f"pick {tok}", tok in main)
# Toolbar order official MobileToolbar
order = [main.index(f'addTool("{n}"') for n in ["hand","select","pencil","eraser","rect","arrow","text"]]
chk("toolbar order", order == sorted(order))
chk("shape popover", "showShapePopover" in main and "showLinearPopover" in main)
chk("selection cursor icon", "cursor arrow" in icon)
# Extra-tools official order + Generate
tools = main[main.index("void showToolsMenu"):]
seq = [tools.index(x) for x in ["Insert image","Sticky note","Frame tool","Web Embed",
       "Draw to shape","Laser pointer","Bucket fill",'"Generate"',"Text to diagram","Mermaid to Excalidraw"]]
chk("extra-tools order", seq == sorted(seq))
# Gestures: pinch anchor + official zoom range, double-tap
chk("pinch anchored", "camX=mx-(startX-camX)" in board)
chk("zoom range 10-3000", "Math.min(30f,zoom*d/lastX)" in board and "Math.max(0.1f" in board)
chk("double-tap edit", "doubleTap" in board and "editAt" in board)
chk("leftover finger guard", "pinching" in board)
# Properties official
for label in ['"Thin","Medium","Bold"','"Solid","Dashed","Dotted"','"Hachure","Cross-hatch","Solid"',
              '"Sharp","Round"','"Architect","Artist","Cartoonist"']:
    chk(f"properties {label}", label in main)
chk("font S=16", "e.fontSize=16f" in main)
chk("model fields", all(x in model for x in ["fillStyle","strokeStyle","roundness","opacity","fontFamily","textAlign"]))
chk("dash pattern official", "8+e.strokeWidth" in board and "1.5f,6+e.strokeWidth" in board)
chk("selection solid 1/zoom", "setStrokeWidth(1f/zoom)" in board)
chk("no WebView", "webkit" not in (main+board).lower())
# Mobile: touch targets
chk("44dp touch cells", "dp(44),dp(44)" in main and "dp(44),1f" in main)
chk("safe-area insets", "systemBars" in main or "SystemWindowInset" in main)

fails = [n for n,ok in checks if not ok]
for n,ok in checks: print(("PASS " if ok else "FAIL ")+n)
print(f"board-audit: {len(checks)-len(fails)}/{len(checks)} pass")
sys.exit(1 if fails else 0)
