import pathlib,sys
b=pathlib.Path(__file__).parent.parent/"app/src/main/java/in/neotech/studylab/board/nativeapp"
iv=(b/"IconView.java").read_text(); ma=(b/"MainActivity.java").read_text(); ap=(b/"AssistPanel.java").read_text()
checks=[
 ("official stroke", "strokeFor" in iv and "1.25f" in iv),
 ("hollow cursor", 'case "select": path' in iv),
 ("square rect", 'rect(cv,4,4,16,16,2)' in iv),
 ("circle ellipse", 'case "ellipse": circ(cv,12,12,9)' in iv),
 ("library divider", "line(cv,15,4,15,20)" in iv),
 ("16dp toolbar icons", 'iconCell(name,16,ink())' in ma),
 ("tools headings", all(x in ma for x in ['heading(c,"ADD"','heading(c,"DRAW"','heading(c,"GENERATE"'])),
 ("no shortcut pills", '"⇧X"' not in ma and '"Laser pointer","K"' not in ma),
 ("picker text", "text(e[3], 13" in ap and "text(e[4], 11" in ap),
 ("square composer + clip no circle", "card(context, 16)" in ap and '"attach", "Attach", 44, 21, false' in ap and "composer.setTextSize(15)" in ap and '"Message Kaju…' in ap),
 ("44dp thumb + small icons", "dp(44), dp(44)" in ap and "dp(17), dp(17)" in ap and "dp(40), dp(40)" in ap),
 ("small square mode toggle", "buildModeToggle" in ap and "segment-square" in ap and '"robot"' in ap and '"kaju"' in ap and "buildModeRow" not in ap),
 ("talk to kaju route", "onTalkToKaju" in ap and "sendToKaju" in ap and "onTalkToKaju" in ma and "postKajuMessage" in ma),
 ("labelled chip row fits", "Choose model" in ap and "Toggle board on or off" in ap and "setFillViewport(true)" in ap),
 ("dots menu all buttons", all(x in ap for x in ['"Web search on/off"','"Settings"','"Effort: Low"','"Board toolbar"','"Minimise Assist"','"Close Assist"'])),
 ("compact header", 'text("AI Assist", 16' in ap and "dp(34), dp(34)" in ap and "headerSub.setSingleLine(true)" in ap),
 ("all messages + empty state", "count == 0" in ap and "0.44f" in ap and "no nested card" in ap),
 ("send states", "0xFF7559B5" in ap and "0xFFAC91EE" in ap),
 ("provider logos", all(x in iv for x in ['case "gemini"','case "claude"','case "openai"','case "meta"'])),
 ("robot+kaju+board icons", all(x in iv for x in ['case "robot"','case "kaju"','case "board"'])),
 ("kaju no model + verified only", "modelIconVisible" in ap and "!talkKaju && isProviderVerified" in ap and "verified_" in ap),
 ("board left model right icon-only", ap.index('"board", "Toggle board') < ap.index('"meta", "Choose model"') and "icon only, never the full model name" in ap),
 ("keyboard ime resize", "Type.ime()" in ma and "Math.max(sb.bottom,ime.bottom)" in ma),
]
checks += [
 ("separate AI/Kaju chats", "kajuStore" in ap and '"kajuChats"' in ap and "store = on ? kajuStore : aiStore" in ap),
 ("kaju reply in chat", "addKajuReply" in ap and "addKajuReply" in ma and "pendingKajuMessage" in ma),
 ("zoom pill top-right", "Gravity.TOP|Gravity.RIGHT; zpp.setMargins(0,dp(54),dp(8),0)" in ma),
]
bad=[n for n,ok in checks if not ok]
print("assist-board-audit:", "ALL PASS" if not bad else f"FAIL {bad}")
sys.exit(1 if bad else 0)
