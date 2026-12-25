#!/usr/bin/env python3
"""Simulated touch-routing E2E (no emulator in VM).

Models the 390x844 layout rects + z-order from MainActivity/AssistPanel
and asserts which layer receives a tap at each point, plus static source
guards for the regression that caused "only zoom works": a MATCH_PARENT
AssistPanel whose weight-1 transparent messages ScrollView covered the
whole board. Zoom buttons had elevation above it, so only zoom worked.
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "app/src/main/java/in/neotech/studylab/board/nativeapp"
main = (SRC / "MainActivity.java").read_text()
assist = (SRC / "AssistPanel.java").read_text()
board = (SRC / "BoardView.java").read_text()

fails = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)

# --- static guards: the touch-sink must not come back ---
check("assist panel is wrap-content, not MATCH_PARENT height",
      "FrameLayout.LayoutParams(-1,-2)" in main and "LayoutParams(-1,-1);\n    ap.gravity" not in main)
check("messages scroll is capped, not weight-1 full height",
      "CappedScrollView" in assist and "MATCH_PARENT, 0, 1f" not in assist)
check("messages GONE when empty", "messagesScroll.setVisibility(GONE)" in assist
      and "syncMessagesVisibility" in assist)
check("panel gaps fall through", "setClickable(false); // transparent gaps" in assist)
check("cards consume their surface", "l.setClickable(true); // card surface" in assist)
check("toolbar cells clickable, icon/wash children not",
      "cell.setClickable(true)" in main and "icon.setClickable(false)" in main
      and "inner.setClickable(false)" in main)
check("board disallows parent intercept + pinch recovery",
      "requestDisallowInterceptTouchEvent(true)" in board and "pinching" in board)
for tool in ["HAND", "SELECT", "PENCIL", "ERASER", "RECT", "ARROW", "TEXT"]:
    check(f"toolbar wires {tool}", f"BoardView.Tool.{tool}" in main)
    check(f"canvas handles {tool}", f"Tool.{tool}" in board)

# --- geometry simulation, 390x844 dp, topmost layer wins ---
# rects: (name, l, t, r, b) in z-order bottom -> top
def hit(layers, x, y):
    for name, l, t, r, b in reversed(layers):
        if l <= x <= r and t <= y <= b:
            return name
    return None

board_rect = ("board", 0, 0, 390, 844)
menu = ("menu", 6, 6, 50, 50)
stars = ("stars", 299, 6, 343, 50)      # margin right 47
library = ("library", 340, 6, 384, 50)  # added after stars, wins overlap
zoom = ("zoom", 12, 745, 132, 781)      # bottom margin 63, h36
undo = ("undo", 300, 741, 372, 785)
toolbar = ("toolbar", 8, 790, 382, 834)
tools = ["hand", "select", "pencil", "eraser", "rect", "arrow", "text", "more"]
tool_rects = [(tools[i], 13 + i * 45.5, 790, 13 + (i + 1) * 45.5, 834) for i in range(8)]

closed = [board_rect, menu, stars, library, undo, zoom, toolbar] + tool_rects
check("closed: canvas centre -> board", hit(closed, 195, 400) == "board")
check("closed: menu -> menu", hit(closed, 28, 28) == "menu")
check("closed: stars -> stars", hit(closed, 321, 28) == "stars")
check("closed: library -> library", hit(closed, 362, 28) == "library")
check("closed: zoom- -> zoom", hit(closed, 29, 763) == "zoom")
check("closed: zoom+ -> zoom", hit(closed, 115, 763) == "zoom")
for i, t in enumerate(tools):
    check(f"closed: toolbar {t} tappable", hit(closed, 13 + i * 45.5 + 22, 812) == t)

# Assist open, no messages: panel = composer (~120) + shelf (~54) + gaps,
# bottom-anchored from ~640; bottom chrome hidden. Board above is live.
composer = ("composer", 10, 640, 380, 760)
shelf = ("shelf", 10, 770, 380, 824)
open_layers = [board_rect, menu, stars, library, composer, shelf]
check("assist open: canvas above composer -> board (draw works)",
      hit(open_layers, 195, 400) == "board")
check("assist open: welcome area -> board", hit(open_layers, 195, 200) == "board")
check("assist open: composer -> composer", hit(open_layers, 195, 700) == "composer")
check("assist open: shelf -> shelf", hit(open_layers, 195, 797) == "shelf")
check("assist open: stars still tappable (close)", hit(open_layers, 321, 28) == "stars")

# Picker open: card above composer; board above picker still live.
picker = ("picker", 10, 280, 380, 630)
picker_layers = [board_rect, menu, stars, library, picker, composer, shelf]
check("picker open: picker row -> picker", hit(picker_layers, 195, 400) == "picker")
check("picker open: above picker -> board", hit(picker_layers, 195, 150) == "board")

print(f"\ntouch-routing: {'ALL PASS' if not fails else str(len(fails)) + ' FAILURES'}")
sys.exit(1 if fails else 0)
