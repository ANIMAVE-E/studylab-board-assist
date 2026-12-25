package in.neotech.studylab.board.nativeapp;

import android.animation.ValueAnimator;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PathMeasure;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.text.Editable;
import android.text.InputFilter;
import android.text.InputType;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.view.GestureDetector;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.PathInterpolator;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * AI Assist panel, programmatic Android Views only (no WebView).
 *
 * <p>Exact mobile port of the web board chatbot (WEB-CHATBOT-BUTTONS.md):
 * floating composer card matching the web screenshot proportions:
 * tall card (radius 20, padding 12), "Ask anything" 16sp top-left in a
 * 64dp-min input area, paperclip 40 circle bottom-left, mic 40 +
 * send/stop 44 bottom-right with context ring, history orb, thinking
 * trace orbiting the card border), queued bar, shelf tucked under the
 * card (gear pill / globe / provider logo, dots outside the shelf on
 * the right; Board On-Off, effort, context, minimise/close live in the
 * dots menu, effort also in the picker footer), no empty banner and no
 * extra context/effort row, plus menu (attach text / refine / slash), model
 * picker with effort footer, effort menu, settings grid with subpages
 * (Chats, Model settings, Advanced, Live log, Storage, API keys),
 * grouped chats, per-model settings, stop + queue (held after
 * stop/failure), streaming, retry on error.
 *
 * <p>Mic runs inside the panel (SpeechRecognizer, en-IN): transcript is
 * appended to the composer, never auto-sent; while busy Queue sends it
 * through the normal dispatch (history + settings). Attach appends text
 * into the composer (10,000 cap); a real file picker needs a host
 * activity-result hook ({@link HostHooks}), so attach offers
 * paste/clipboard plus the existing host image-insert callback.
 * No silent provider fallback. Offline except the AI call itself.
 */
public class AssistPanel extends LinearLayout {

    public interface Listener {
        void onSend(String text, String route, String model, String effort, boolean boardOn);
        void onAttach();
        void onMic();
    }

    /** Optional host hooks (additive). Return true when handled. Without
     *  hooks: close removes the panel + restores sibling bottom chrome,
     *  dots toggles the sibling "Board tools" toolbar, attach = paste. */
    public interface HostHooks {
        default boolean onCloseRequested() { return false; }
        default boolean onToolbarToggleRequested(boolean show) { return false; }
        default boolean onAttachTextFileRequested() { return false; }
        /** Talk to Kaju: send the user's message to Kaju via the live
         *  connector relay. Return true only when actually queued. */
        default boolean onTalkToKaju(String text) { return false; }
        /** Open Connect Kaju setup (pairing). Return true when shown. */
        default boolean onKajuSetupRequested() { return false; }
        default boolean isKajuConnected() { return false; }
    }

    public static final String KEY_META = "meta";
    public static final String KEY_GEMINI = "gemini";
    public static final String KEY_CLAUDE = "claude";
    public static final String KEY_OPENAI = "openai";

    private static final String[][] CATEGORIES = {
            {"", "AUTO", "muse-spark-1.3", "Auto", "Site default"},
            {"META DIRECT (YOUR KEY)", "META_DIRECT", "muse-spark-1.3", "muse-spark-1.3", "Your Meta API key"},
            {"", "META_DIRECT", "muse-ember-1.1", "muse-ember-1.1", "Your Meta API key"},
            {"", "META_DIRECT", "muse-wonder-1.0", "muse-wonder-1.0", "Your Meta API key"},
            {"META VIA CLOUDFLARE", "META_CLOUDFLARE", "muse-wonder-1.0", "muse-wonder-1.0", "Meta via Cloudflare /api/meta"},
            {"", "META_CLOUDFLARE", "muse-ember-1.1", "muse-ember-1.1", "Meta via Cloudflare /api/meta"},
            {"", "META_CLOUDFLARE", "muse-spark-1.3", "muse-spark-1.3", "Meta via Cloudflare /api/meta"},
            {"OTHER PROVIDERS", "GEMINI", "gemini-2.5-flash", "Gemini 2.5 Flash", "Your Gemini API key"},
            {"", "GEMINI", "gemini-2.5-pro", "Gemini 2.5 Pro", "Your Gemini API key"},
            {"", "CLAUDE", "claude-sonnet-4-5", "Claude Sonnet 4.5", "Your Claude API key"},
            {"", "OPENAI", "gpt-5", "GPT-5", "Your OpenAI API key"},
            {"", "OPENAI", "gpt-5-mini", "GPT-5 mini", "Your OpenAI API key"},
    };
    private static final String[] EFFORTS = {"low", "medium", "high", "max"};
    private static final String[] EFFORT_LABELS = {"Low", "Medium", "High", "Max"};
    private static final String[][] SLASH = {
            {"/quiz", "Quiz me on a topic"}, {"/eli5", "Explain like I'm five"},
            {"/deep", "Deep dive, step by step"}, {"/exam", "Exam-style practice"},
    };
    private static final int ATTACH_CAP = 10000;
    private static final int REQ_AUDIO_PANEL = 0x4153;

    private final SecureKeys keys;
    private final Listener listener;
    private HostHooks hooks;
    private final SharedPreferences prefs;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private ProviderRouter.ChatStore store = new ProviderRouter.ChatStore();
    // Separate histories: AI Assist chats and Talk-to-Kaju chats never mix.
    private ProviderRouter.ChatStore aiStore = store;
    private ProviderRouter.ChatStore kajuStore = new ProviderRouter.ChatStore();
    private boolean kajuWaiting = false;
    private ProviderRouter.Settings settings = new ProviderRouter.Settings();
    private ProviderRouter.LiveLog liveLog = new ProviderRouter.LiveLog();
    private final ProviderRouter.SendQueue queue = new ProviderRouter.SendQueue();
    private String pendingChatId, lastUserText;
    private boolean lastReplyWasError, queueHeld, minimised, historyExpanded,
            toolbarShown, composerExpanded;
    private long busySince;
    private View streamingWrap, thinkingWrap;
    private TextView streamingBody;

    private boolean dark = true, boardOn = true, busy = false, talkKaju = false;
    private LinearLayout headerRow, modeRow;
    private TextView headerTitle, headerSub, shelfEffortLabel;
    private FrameLayout aiModeBtn, kajuModeBtn;
    private IconView aiModeIcon, kajuModeIcon;
    private LinearLayout modelChip;
    private String route = "META_CLOUDFLARE", model = "muse-spark-1.3", effort = "low";

    private int cCard, cCard2, cBorder, cFocus, cText, cMuted, cPlaceholder,
            cSelected, cAccent, cAccentText, cSegment, cShelf, cMenu, cHover,
            cSendDisabled, cSendIconOff;

    private final ScrollView messagesScroll;
    private final LinearLayout messages;
    private final TextView emptyLabel, statusLabel;
    private final LinearLayout plusMenu, slashMenu, effortMenu, dotsMenu, pickerCard, settingsCard;
    private TextView dotsBoardLabel, dotsEffortLabel, dotsContextLabel;
    private final ScrollView pickerScroll;
    private final TextView settingsTitle;
    private final View settingsBack, settingsStop;
    private final LinearLayout gridPage, chatsPage, modelPage, advancedPage,
            logPage, storagePage, keysPage;
    private String settingsPage = "grid";
    private final LinearLayout queueCard, queueList;
    private final FrameLayout composerWrap;
    private final LinearLayout composerCard, composerTopRow, composerBottomRow;
    private final EditText composer;
    private final View clipBtn, micBtn, sendBtn, queueBtn, orbBtn, orbDot;
    private final IconView sendIcon, micIcon;
    private final TraceView trace;
    private final RingView sendRing;
    private final LinearLayout shelf, extraShelf;
    private final android.widget.HorizontalScrollView shelfScroll;
    private final TextView boardToggle, modelName, effortLabel, contextLabel;
    private final IconView metaIcon;
    private final View globeBtn, gearBtn, expandBtn;
    private final ContextBar contextBar;
    private LinearLayout chatsList, examplesList, toolsList;
    private TextView logView, storageLabel, logCount, settingsError, modelBanner,
            boardPillLabel, formatLabel, schemaNote, streamingCheck, webCheck;
    private EditText tempField, topPField, maxTokensField, schemaField;
    private boolean advancedDirty, modelDirty;
    private final List<ExampleRow> exampleRows = new ArrayList<>();
    private final List<ToolRow> toolRows = new ArrayList<>();

    private final List<View> cards = new ArrayList<>();
    private final List<TextView> primaryTexts = new ArrayList<>();
    private final List<TextView> mutedTexts = new ArrayList<>();
    private final List<IconView> primaryIcons = new ArrayList<>();
    private final List<IconView> mutedIcons = new ArrayList<>();
    private final List<EditText> fields = new ArrayList<>();
    private final List<Row> rows = new ArrayList<>();
    private final List<TextView> effortBtns = new ArrayList<>();
    private final List<KeyRow> keyRows = new ArrayList<>();
    private final List<View[]> bubbles = new ArrayList<>();

    private SpeechRecognizer recognizer;
    private boolean listening, micOnlineRetry, micPendingPermission;
    private ValueAnimator hintAnimator;

    // Holder refs assigned by build* helpers before final fields are set.
    private TextView settingsTitleRef, boardToggleRef, modelNameRef;
    private View settingsBackRef, settingsStopRef, gearBtnRef, globeBtnRef, expandBtnRef;
    private LinearLayout gridPageRef, chatsPageRef, modelPageRef, advancedPageRef,
            logPageRef, storagePageRef, keysPageRef;
    private IconView metaIconRef;
    private LinearLayout modelChipRef;

    private static final class Row {
        String route, model, defaultSub;
        View headerView;
        LinearLayout view;
        TextView name, sub;
        IconView check;
        boolean unavailable;
    }
    private static final class KeyRow { String provider; TextView status; EditText field; }
    private static final class ExampleRow { String role = "user"; TextView roleBtn; EditText text; }
    private static final class ToolRow { EditText name, desc, params; }

    public void setHostHooks(HostHooks hooks) { this.hooks = hooks; }

    public AssistPanel(Context context, SecureKeys keys, Listener listener) {
        super(context);
        this.keys = keys;
        this.listener = listener;
        prefs = context.getSharedPreferences("assist", Context.MODE_PRIVATE);
        loadState();
        initVerifiedKeys();
        setOrientation(VERTICAL);
        setBackgroundColor(0x00000000); // transparent over pure #121212 canvas
        setClickable(false);
        setPadding(0, 0, 0, 0);

        headerRow = buildHeader(context);
        headerRow.setVisibility(GONE);
        modeRow = buildEditorialNavBar(context);
        modeRow.setVisibility(GONE);

        // Expandable dark-slate chat history card (Spec §2.3: margin 0 14dp 7dp, maxHeight 40%)
        LinearLayout chatSheet = new LinearLayout(context);
        chatSheet.setOrientation(VERTICAL);
        chatSheet.setTag("history-card");
        chatSheet.setPadding(dp(9), dp(9), dp(9), dp(9));
        cards.add(chatSheet);
        chatSheet.addView(headerRow, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        messages = new LinearLayout(context);
        messages.setOrientation(VERTICAL);
        messages.setPadding(dp(4), dp(4), dp(4), dp(4));
        messagesScroll = new CappedScrollView(context,
                Math.round(getResources().getDisplayMetrics().heightPixels * 0.40f));
        messagesScroll.setVerticalScrollBarEnabled(false);
        messagesScroll.setTag("stream");
        messagesScroll.addView(messages, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        messagesScroll.setVisibility(GONE);
        chatSheet.addView(messagesScroll, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        emptyLabel = text("Ask anything. Simple AI chat.", 14, true);
        emptyLabel.setGravity(Gravity.CENTER);
        emptyLabel.setPadding(dp(16), dp(28), dp(16), dp(28));
        primaryTexts.add(emptyLabel);
        emptyLabel.setVisibility(GONE);
        chatSheet.addView(emptyLabel, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        chatSheet.setVisibility(GONE);
        LayoutParams sheetLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sheetLp.leftMargin = dp(14);
        sheetLp.rightMargin = dp(14);
        sheetLp.bottomMargin = dp(7);
        addView(chatSheet, sheetLp);

        statusLabel = text("", 12, false);
        statusLabel.setGravity(Gravity.CENTER);
        statusLabel.setPadding(dp(12), dp(5), dp(12), dp(5));
        statusLabel.setTag("pill");
        cards.add(statusLabel);
        mutedTexts.add(statusLabel);
        statusLabel.setVisibility(GONE);
        LayoutParams statusLp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        statusLp.gravity = Gravity.CENTER_HORIZONTAL;
        statusLp.topMargin = dp(6);
        statusLp.bottomMargin = dp(2);
        addView(statusLabel, statusLp);

        plusMenu = buildPlusMenu(context);
        addView(plusMenu, popParams(Gravity.START, dp(14), 240));
        slashMenu = buildSlashMenu(context);
        addView(slashMenu, popParams(Gravity.START, dp(14), 320));
        effortMenu = buildEffortMenu(context);
        addView(effortMenu, popParams(Gravity.END, dp(14), 220));
        dotsMenu = buildDotsMenu(context);
        addView(dotsMenu, popParams(Gravity.END, dp(14), 240));

        pickerCard = buildPicker(context);
        pickerScroll = (ScrollView) pickerCard.getChildAt(1);
        pickerCard.setVisibility(GONE);
        LayoutParams pickerLp = cardParams();
        pickerLp.leftMargin = dp(14); pickerLp.rightMargin = dp(14); pickerLp.bottomMargin = dp(7);
        addView(pickerCard, pickerLp);

        // Spec §3: In-Card Mobile Settings Grid (.bd-mobile-settings) lives INSIDE composerCard
        settingsCard = buildSettings(context);
        settingsTitle = settingsTitleRef;
        settingsBack = settingsBackRef;
        settingsStop = settingsStopRef;
        gridPage = gridPageRef; chatsPage = chatsPageRef; modelPage = modelPageRef;
        advancedPage = advancedPageRef; logPage = logPageRef;
        storagePage = storagePageRef; keysPage = keysPageRef;
        settingsCard.setVisibility(GONE);

        queueCard = card(context, 8);
        queueCard.setPadding(dp(8), dp(4), dp(8), dp(4));
        queueList = new LinearLayout(context);
        queueList.setOrientation(VERTICAL);
        queueCard.addView(queueList);
        queueCard.setVisibility(GONE);
        LayoutParams queueLp = cardParams();
        queueLp.leftMargin = dp(14);
        queueLp.rightMargin = dp(14);
        queueLp.bottomMargin = dp(4);
        addView(queueCard, queueLp);

        // ---- Tier 1: Main Composer Card (.bd-card: opaque gradient at zIndex 2f above tucked shelf) ----
        composerWrap = new FrameLayout(context);
        composerWrap.setElevation(dp(10));
        composerWrap.setTranslationZ(dp(2));
        composerCard = card(context, 16);
        composerCard.setTag("composer");
        composerCard.setAlpha(1f);
        composerCard.setPadding(dp(9), dp(9), dp(9), dp(9));
        composerTopRow = row(context);
        composerTopRow.setGravity(Gravity.TOP);
        composerBottomRow = row(context);
        composerBottomRow.setGravity(Gravity.CENTER_VERTICAL);
        composerBottomRow.setVisibility(VISIBLE);

        clipBtn = circleBtn(context, "attach", "Add context or commands", 36, 18, true);
        clipBtn.setOnClickListener(v -> togglePopover(plusMenu));
        micBtn = circleBtn(context, "mic", "Voice input — tap and speak", 36, 18, false);
        micIcon = (IconView) ((FrameLayout) micBtn).getChildAt(0);
        micBtn.setOnClickListener(v -> toggleMic());

        TextView qb = text("Queue", 12, false);
        qb.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        qb.setGravity(Gravity.CENTER);
        qb.setPadding(dp(8), dp(4), dp(8), dp(4));
        qb.setMinimumHeight(dp(36));
        qb.setTag("hoverbtn");
        cards.add(qb);
        primaryTexts.add(qb);
        qb.setContentDescription("Queue message");
        qb.setClickable(true);
        qb.setFocusable(true);
        qb.setVisibility(GONE);
        qb.setOnClickListener(v -> queueComposer());
        queueBtn = qb;

        FrameLayout send = new FrameLayout(context);
        send.setContentDescription("Send");
        send.setClickable(true);
        send.setFocusable(true);
        sendRing = new RingView(context);
        send.addView(sendRing, new FrameLayout.LayoutParams(dp(36), dp(36), Gravity.CENTER));
        sendIcon = new IconView(context, "send", 0);
        send.addView(sendIcon, new FrameLayout.LayoutParams(dp(16), dp(16), Gravity.CENTER));
        send.setOnClickListener(v -> { if (busy) stop(); else sendComposer(); });
        sendBtn = send;

        composer = new EditText(context);
        composer.setHint("Ask anything");
        composer.setTextSize(14);
        composer.setBackground(null);
        composer.setPadding(dp(7), dp(11), dp(28), dp(11));
        composer.setMinHeight(dp(44));
        composer.setMaxHeight(dp(180));
        composer.setGravity(Gravity.TOP | Gravity.START);
        composer.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        composer.setImeOptions(EditorInfo.IME_ACTION_SEND | EditorInfo.IME_FLAG_NO_ENTER_ACTION);
        composer.setVerticalScrollBarEnabled(true);
        composer.setLineSpacing(0f, 1.35f);
        String draft = prefs.getString("draft", "");
        if (draft != null && !draft.isEmpty()) composer.setText(draft);
        composer.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence c, int a, int b, int d) { }
            public void onTextChanged(CharSequence c, int a, int b, int d) {
                prefs.edit().putString("draft", c.toString()).apply();
                updateComposerLayout();
                updateSendState();
                updateSlashVisibility();
            }
            public void afterTextChanged(Editable e) { }
        });
        composer.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                if (busy) queueComposer(); else sendComposer();
                return true;
            }
            return false;
        });
        composer.setOnKeyListener((v, keyCode, event) -> {
            if (keyCode == KeyEvent.KEYCODE_ENTER
                    && event.getAction() == KeyEvent.ACTION_DOWN
                    && !event.isShiftPressed()) {
                if (busy) queueComposer(); else sendComposer();
                return true;
            }
            return false;
        });
        composer.setOnFocusChangeListener((v, hasFocus) -> applyTheme());
        fields.add(composer);

        layoutComposerControls(true);
        composerCard.addView(composerTopRow, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LayoutParams bottomLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bottomLp.topMargin = dp(4);
        composerCard.addView(composerBottomRow, bottomLp);
        // Embedded in-card settings grid & subpages (hidden until gear tapped)
        composerCard.addView(settingsCard, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        GestureDetector doubleTap = new GestureDetector(context,
                new GestureDetector.SimpleOnGestureListener() {
                    @Override public boolean onDoubleTap(MotionEvent e) {
                        if (settingsCard.getVisibility() == VISIBLE) return false;
                        historyExpanded = !historyExpanded;
                        syncMessagesVisibility();
                        applyTheme();
                        return true;
                    }
                });
        composerCard.setOnTouchListener((v, e) -> { doubleTap.onTouchEvent(e); return false; });
        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        composerWrap.addView(composerCard, cardLp);
        trace = new TraceView(context);
        trace.setVisibility(GONE);
        FrameLayout.LayoutParams traceLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
        composerWrap.addView(trace, traceLp);
        // Top-right glossy orb ONLY (Spec §0 #4 & §2.4: 32x32dp hit target, 11x11dp sphere, 5dp top/end)
        FrameLayout orb = new FrameLayout(context);
        orb.setContentDescription("Expand chat thread");
        orb.setClickable(true);
        orb.setFocusable(true);
        orbDot = new View(context);
        FrameLayout.LayoutParams dotLp = new FrameLayout.LayoutParams(dp(11), dp(11), Gravity.TOP | Gravity.END);
        dotLp.topMargin = dp(5);
        dotLp.rightMargin = dp(5);
        orb.addView(orbDot, dotLp);
        orb.setOnClickListener(v -> {
            historyExpanded = !historyExpanded;
            addLog("tap", "Glossy orb " + (historyExpanded ? "open" : "closed"));
            syncMessagesVisibility();
            applyTheme();
        });
        orbBtn = orb;
        orb.setVisibility(VISIBLE);
        FrameLayout.LayoutParams orbLp = new FrameLayout.LayoutParams(dp(32), dp(32));
        orbLp.gravity = Gravity.TOP | Gravity.END;
        composerWrap.addView(orb, orbLp);
        LayoutParams wrapLp = cardParams();
        wrapLp.leftMargin = dp(14);
        wrapLp.rightMargin = dp(14);
        wrapLp.topMargin = dp(0);
        addView(composerWrap, wrapLp);

        // ---- Tier 2: Tucked Under-Shelf (.bd-shelf: -3dp tucked, 8dp inset, #1B2331) + Outside 20x36dp ... ----
        shelf = buildShelf(context);
        gearBtn = gearBtnRef;
        globeBtn = globeBtnRef;
        boardToggle = boardToggleRef;
        modelName = modelNameRef;
        metaIcon = metaIconRef;
        modelChip = modelChipRef;
        expandBtn = expandBtnRef;
        shelfScroll = new android.widget.HorizontalScrollView(context);
        shelfScroll.setHorizontalScrollBarEnabled(false);
        shelfScroll.setFillViewport(true);
        shelfScroll.addView(shelf, new android.widget.HorizontalScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        FrameLayout shelfRow = new FrameLayout(context);
        shelfRow.setElevation(dp(2));
        shelfRow.setTranslationZ(0f);
        FrameLayout.LayoutParams sLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sLp.leftMargin = dp(22);  // 14dp card margin + 8dp shelf inset
        sLp.rightMargin = dp(22); // symmetrical inset; ... dots sit immediately outside right edge
        shelfRow.addView(shelfScroll, sLp);

        FrameLayout dots = shelfIconBtn(context, "dots", "Toggle board drawing toolbar");
        dots.setTag("dots");
        cards.add(dots);
        IconView dotsIv = (IconView) dots.getChildAt(0);
        dotsIv.setLayoutParams(new FrameLayout.LayoutParams(dp(14), dp(14), Gravity.CENTER));
        dots.setOnClickListener(v -> {
            toolbarShown = !toolbarShown;
            boolean handled = hooks != null && hooks.onToolbarToggleRequested(toolbarShown);
            if (!handled) togglePopover(dotsMenu);
            applyTheme();
        });
        dots.setOnLongClickListener(v -> { togglePopover(dotsMenu); return true; });
        expandBtnRef = dots;
        FrameLayout.LayoutParams dLp = new FrameLayout.LayoutParams(dp(20), dp(36), Gravity.END | Gravity.CENTER_VERTICAL);
        dLp.topMargin = dp(4);
        dLp.rightMargin = dp(2);
        shelfRow.addView(dots, dLp);

        LayoutParams shelfLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        shelfLp.topMargin = -dp(8); // tucks cleanly behind opaque composerCard bottom corners (zero seam stubs)
        addView(shelfRow, shelfLp);

        extraShelf = row(context);
        extraShelf.setGravity(Gravity.CENTER_VERTICAL);
        extraShelf.setPadding(dp(14), dp(3), dp(8), dp(3));
        contextBar = new ContextBar(context);
        extraShelf.addView(contextBar, new LayoutParams(dp(24), dp(4)));
        contextLabel = text("0%", 11, false);
        mutedTexts.add(contextLabel);
        LayoutParams ctxLp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        ctxLp.leftMargin = dp(6);
        extraShelf.addView(contextLabel, ctxLp);
        extraShelf.addView(spacer(context));
        LinearLayout effortChip = chipRow(context, "spark", "Reasoning effort");
        effortLabel = text("Low", 11, false);
        primaryTexts.add(effortLabel);
        effortChip.addView(effortLabel);
        IconView chev = new IconView(context, "chevron", 0);
        mutedIcons.add(chev);
        effortChip.addView(chev, new LayoutParams(dp(11), dp(11)));
        effortChip.setOnClickListener(v -> {
            if (busy) { showStatus("Effort is locked while replying"); return; }
            togglePopover(effortMenu);
        });
        extraShelf.addView(effortChip);
        View minimise = smallIconBtn(context, "chevron", "Minimise Assist");
        minimise.setOnClickListener(v -> setMinimised(true));
        extraShelf.addView(minimise);
        View close = smallIconBtn(context, "close", "Close Assist");
        close.setOnClickListener(v -> closePanel());
        extraShelf.addView(close);
        extraShelf.setVisibility(GONE); // web has no extra row; see dots menu
        addView(extraShelf, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        AiClient.setLogSink((kind, text) -> post(() -> addLog(kind, text)));
        renderActiveChat();
        refreshChatsUi();
        refreshSettingsUi();
        refreshLogUi();
        refreshQueueUi();
        refreshPickerSubs();
        updateComposerLayout();
        applyTheme();
        updateSendState();
        startHintCycle();
    }

    // ------------------------------------------------------------------ API

    public void addMessage(String who, String text) {
        boolean user = who != null && (who.equalsIgnoreCase("you") || who.equalsIgnoreCase("user"));
        if (!user) {
            removeStreaming();
            removeThinking();
        }
        boolean error = !user && lastReplyWasError;
        if (error && text != null && text.trim().equals("Stopped"))
            text = "Stopped this turn.";
        renderMessage(who, text, true, error);
        String chatId = pendingChatId != null ? pendingChatId : store.activeId;
        if (chatId != null && text != null && !text.trim().isEmpty()) {
            if (user) {
                store.addMessage(chatId, "user", text, System.currentTimeMillis());
                saveChats();
                refreshChatsUi();
            } else if (!error) {
                store.addMessage(chatId, "assistant", text, System.currentTimeMillis());
                saveChats();
                refreshChatsUi();
            }
        }
        if (!user) lastReplyWasError = false;
        updateContextMeter();
    }

    public void setBusy(boolean busy) {
        boolean wasBusy = this.busy;
        this.busy = busy;
        if (busy) {
            busySince = System.currentTimeMillis();
            showThinking();
            trace.setVisibility(VISIBLE);
            trace.start();
            handler.removeCallbacks(busyTicker);
            handler.postDelayed(busyTicker, 1000);
        } else {
            handler.removeCallbacks(busyTicker);
            trace.stop();
            trace.setVisibility(GONE);
            removeThinking();
            if (statusLabel.getText().toString().startsWith("Thinking"))
                statusLabel.setVisibility(GONE);
        }
        if (settingsStop != null) settingsStop.setVisibility(busy ? VISIBLE : GONE);
        updateSendState();
        syncMessagesVisibility();
        if (wasBusy && !busy && !queue.isEmpty()) {
            if (queueHeld || lastReplyWasError) {
                queueHeld = true;
                refreshQueueUi();
                showStatus("Queued message held — tap Send in the queue bar");
            } else {
                postDelayed(() -> {
                    if (!this.busy && !queueHeld) {
                        String next = queue.poll();
                        refreshQueueUi();
                        if (next != null) dispatch(next);
                    }
                }, 30);
            }
        }
    }

    private final Runnable busyTicker = new Runnable() {
        @Override public void run() {
            if (!busy) return;
            long secs = (System.currentTimeMillis() - busySince) / 1000;
            if (secs >= 4)
                statusLabel.setText("Thinking… " + routeLabel() + " · " + secs + "s");
            handler.postDelayed(this, 1000);
        }
    };

    public String getRoute() { return route; }
    public String getModel() { return model; }
    public String getEffort() { return effort; }
    public boolean isBoardOn() { return boardOn; }
    public boolean isMinimised() { return minimised; }
    public ProviderRouter.Settings getSettings() { return settings.copy(); }
    public String getActiveChatId() { return aiStore.activeId; }
    public String exportChatsJson() { return aiStore.toJson(); }
    public String getLiveLogText() { return liveLog.exportText(); }

    public int importChatsJson(String json) {
        boolean looksValid = json != null && json.trim().startsWith("{")
                && json.contains("\"chats\"");
        int added = aiStore.importMerge(json == null ? "" : json);
        saveChats();
        renderActiveChat();
        refreshChatsUi();
        addLog("info", "Imported " + added + " chat(s)");
        if (!looksValid) showStatus("Import failed — not a chats export");
        else showStatus("Imported " + added + " chat(s)");
        return added;
    }

    public void newChat() {
        if (busy) {
            addLog("info", "New chat blocked while replying");
            showStatus("Wait for the reply, or stop it first");
            return;
        }
        ProviderRouter.Chat active = store.active();
        if (active != null && active.messages.isEmpty()) {
            showStatus("Already in a new chat");
            hidePopovers();
            focusComposer();
            return;
        }
        ProviderRouter.Chat c = store.create(UUID.randomUUID().toString(),
                System.currentTimeMillis());
        c.route = route; c.model = model; c.effort = effort; c.boardOn = boardOn;
        saveChats();
        renderActiveChat();
        refreshChatsUi();
        addLog("info", "New chat");
        hidePopovers();
        showStatus("New chat");
        focusComposer();
    }

    public void showPicker() {
        hidePopovers();
        pickerCard.setVisibility(VISIBLE);
        animateIn(pickerCard, dp(12));
        refreshPickerSubs();
        scrollSelectedIntoView();
        syncMessagesVisibility();
    }

    public void setDark(boolean dark) {
        this.dark = dark;
        applyTheme();
    }

    /** Host hook result / external attach: append text into the composer. */
    public void attachText(String name, String content) {
        if (content == null || content.isEmpty()) {
            showStatus("Nothing to attach");
            return;
        }
        String current = composer.getText().toString();
        String joined = current.isEmpty() ? content
                : current + (current.endsWith("\n") ? "" : "\n") + content;
        if (joined.length() > ATTACH_CAP) joined = joined.substring(0, ATTACH_CAP);
        composer.setText(joined);
        composer.setSelection(joined.length());
        addLog("info", "Attached " + (name == null ? "text" : name)
                + " (" + content.length() + " chars)");
        showStatus("Attached " + (name == null ? "text" : name) + "…");
        focusComposer();
    }

    /** Append spoken/prefilled text without sending (mic path uses this). */
    public void appendComposerText(String text) {
        if (text == null || text.trim().isEmpty()) return;
        String current = composer.getText().toString();
        String joined = current.trim().isEmpty() ? text.trim()
                : current.replaceAll("\\s+$", "") + " " + text.trim();
        composer.setText(joined);
        composer.setSelection(joined.length());
        focusComposer();
    }

    public void prefillComposer(String text) {
        composer.setText(text == null ? "" : text);
        composer.setSelection(composer.getText().length());
        focusComposer();
    }

    // ------------------------------------------------------------- sending

    private void sendComposer() {
        String text = composer.getText().toString().trim();
        if (text.isEmpty()) return;
        composer.setText("");
        if (talkKaju) sendToKaju(text); else dispatch(text);
    }

    /** Talk to Kaju: message goes to Kaju through the connector relay
     *  (state.userMessage). No model call, no credits. If Connect Kaju is
     *  off, open its setup instead of pretending it sent. */
    private void sendToKaju(String text) {
        if (kajuStore.active() == null)
            kajuStore.create(UUID.randomUUID().toString(), System.currentTimeMillis());
        addMessage("You", text); // persists in Kaju store only (store==kajuStore here)
        addLog("user", "[to Kaju] " + text);
        boolean sent = hooks != null && hooks.onTalkToKaju(text);
        if (sent) {
            kajuWaiting = true;
            statusLabel.setText("Sent to Kaju — waiting for reply…");
            statusLabel.setVisibility(VISIBLE);
        } else {
            addMessage("AI", "Connect Kaju is off, so this was not sent. Opening Connect Kaju setup — turn it on, then send again.");
            if (hooks != null) hooks.onKajuSetupRequested();
        }
        syncMessagesVisibility();
        applyTheme();
    }

    /** Kaju reply from the connector: lands in the Kaju chat only,
     *  never in AI Assist history. Renders live if that chat is open. */
    public void addKajuReply(String text) {
        if (text == null || text.trim().isEmpty()) return;
        if (kajuStore.active() == null)
            kajuStore.create(UUID.randomUUID().toString(), System.currentTimeMillis());
        kajuStore.addMessage(kajuStore.activeId, "assistant", text.trim(),
                System.currentTimeMillis());
        saveChats();
        kajuWaiting = false;
        if (talkKaju) {
            renderMessage("AI", text.trim(), true, false);
            statusLabel.setVisibility(GONE);
            syncMessagesVisibility();
            applyTheme();
        }
        refreshChatsUi();
        addLog("info", "Kaju reply received");
    }
    public boolean isKajuWaiting() { return kajuWaiting; }

    public void setTalkKaju(boolean on) {
        talkKaju = on;
        store = on ? kajuStore : aiStore; // separate history per mode
        hidePopovers();
        composer.setHint(on ? "Message Kaju…" : "Message AI Assist…");
        if (headerTitle != null) headerTitle.setText(on ? "Talk to Kaju" : "AI Assist");
        if (headerSub != null) headerSub.setText(on
                ? (hooks != null && hooks.isKajuConnected()
                        ? "Kaju connected · sees this board" : "Connect Kaju to start")
                : (boardOn ? "Board On · sees this board" : "Board Off · plain chat"));
        addLog("tap", on ? "Mode: Talk to Kaju" : "Mode: AI Assist");
        if (emptyLabel != null) emptyLabel.setText(on
                ? "Message Kaju — replies appear here."
                : "Ask AI Assist to teach or draw, or talk to Kaju directly.");
        renderActiveChat();
        refreshChatsUi();
        applyTheme();
        focusComposer();
    }
    public boolean isTalkKaju() { return talkKaju; }

    private void queueComposer() {
        String text = composer.getText().toString().trim();
        if (text.isEmpty()) return;
        if (talkKaju) { composer.setText(""); sendToKaju(text); return; }
        if (!busy) { composer.setText(""); dispatch(text); return; }
        if (queue.enqueue(text)) {
            composer.setText("");
            queueHeld = false;
            refreshQueueUi();
            addLog("info", "Queued: " + text);
            showStatus("Queued — sends after this reply");
        } else {
            showStatus("Queue full (" + ProviderRouter.SendQueue.CAP + ")");
            addLog("error", "Queue full");
        }
        updateSendState();
    }

    static String expandSlash(String text) {
        String t = text.trim();
        String[][] map = {
                {"/quiz", "Quiz me on: "}, {"/eli5", "Explain like I'm five: "},
                {"/deep", "Teach me deep, step by step: "},
                {"/exam", "Exam-style practice on: "},
        };
        for (String[] m : map) {
            if (t.equals(m[0])) return m[1].trim();
            if (t.startsWith(m[0] + " ")) return m[1] + t.substring(m[0].length()).trim();
        }
        return text;
    }

    private void dispatch(String rawText) {
        String text = expandSlash(rawText);
        ProviderRouter.Chat chat = store.active();
        if (chat == null)
            chat = store.create(UUID.randomUUID().toString(), System.currentTimeMillis());
        chat.route = route; chat.model = model; chat.effort = effort; chat.boardOn = boardOn;
        store.addMessage(chat.id, "user", text, System.currentTimeMillis());
        pendingChatId = chat.id;
        lastUserText = text;
        lastReplyWasError = false;
        saveChats();
        refreshChatsUi();
        renderMessage("You", text, true, false);
        hidePopovers();
        addLog("user", text);
        configureAi(chat);
        setBusy(true);
        statusLabel.setText("Thinking… " + routeLabel() + " · context ~"
                + contextPercent() + "%");
        statusLabel.setVisibility(VISIBLE);
        if (listener != null) listener.onSend(text, route, model, effort, boardOn);
        else { setBusy(false); addMessage("AI", "No AI handler connected"); }
        updateContextMeter();
    }

    private void configureAi(ProviderRouter.Chat chat) {
        AiClient.configure(settings, new ArrayList<>(chat.messages), new AiClient.Cb() {
            public void onText(String t) { }
            public void onError(String e) { lastReplyWasError = true; }
            public void onDelta(String full) { post(() -> showStreaming(full)); }
            public void onStopped(String partial) {
                lastReplyWasError = partial == null || partial.isEmpty();
                if (!lastReplyWasError) queueHeld = true;
            }
        });
    }

    private void retryLast() {
        if (busy || lastUserText == null) return;
        ProviderRouter.Chat chat = store.active();
        if (chat == null) return;
        pendingChatId = chat.id;
        lastReplyWasError = false;
        addLog("info", "Retry: " + lastUserText);
        configureAi(chat);
        setBusy(true);
        statusLabel.setText("Thinking… " + routeLabel());
        statusLabel.setVisibility(VISIBLE);
        if (listener != null) listener.onSend(lastUserText, route, model, effort, boardOn);
        else setBusy(false);
    }

    /** Stop: cancels the request, keeps partial text, holds the queue. */
    public void stop() {
        if (!busy) return;
        queueHeld = !queue.isEmpty();
        statusLabel.setText("Stopping…");
        statusLabel.setVisibility(VISIBLE);
        addLog("info", "Stop tapped");
        if (!AiClient.cancelActive()) {
            setBusy(false);
            addMessage("AI", "Stopped this turn.");
        }
        refreshQueueUi();
    }

    private void showStreaming(String full) {
        String shown = full == null ? "" : full;
        int draw = shown.indexOf("[[draw]]");
        if (draw >= 0) shown = shown.substring(0, draw).trim();
        removeThinking();
        if (streamingBody == null) {
            renderMessage("AI", shown.isEmpty() ? "…" : shown, true, false);
            streamingWrap = messages.getChildAt(messages.getChildCount() - 1);
            streamingBody = (TextView) bubbles.get(bubbles.size() - 1)[1];
        } else {
            streamingBody.setText(shown.isEmpty() ? "…" : shown);
        }
        syncMessagesVisibility();
        messagesScroll.post(() -> messagesScroll.smoothScrollTo(0,
                Math.max(0, messages.getHeight() - messagesScroll.getHeight())));
    }

    private void removeStreaming() {
        if (streamingWrap != null) {
            messages.removeView(streamingWrap);
            if (!bubbles.isEmpty()) bubbles.remove(bubbles.size() - 1);
            streamingWrap = null;
            streamingBody = null;
        }
    }

    private void showThinking() {
        if (thinkingWrap != null) return;
        Context c = getContext();
        LinearLayout bubble = new LinearLayout(c);
        bubble.setOrientation(HORIZONTAL);
        bubble.setGravity(Gravity.CENTER_VERTICAL);
        bubble.setPadding(dp(12), dp(8), dp(8), dp(8));
        bubble.setTag("assistant");
        cards.add(bubble);
        TextView t = text("AI Assist is thinking…", 14, false);
        mutedTexts.add(t);
        bubble.addView(t, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView stopBtn = text("Stop", 13, true);
        stopBtn.setPadding(dp(12), dp(8), dp(12), dp(8));
        stopBtn.setContentDescription("Stop this turn");
        stopBtn.setClickable(true);
        stopBtn.setFocusable(true);
        primaryTexts.add(stopBtn);
        stopBtn.setOnClickListener(v -> stop());
        bubble.addView(stopBtn);
        LinearLayout wrap = row(c);
        wrap.setGravity(Gravity.START);
        LayoutParams lp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(3);
        lp.bottomMargin = dp(3);
        wrap.addView(bubble, lp);
        messages.addView(wrap, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        thinkingWrap = wrap;
        applyTheme();
    }

    private void removeThinking() {
        if (thinkingWrap != null) {
            messages.removeView(thinkingWrap);
            thinkingWrap = null;
        }
    }

    // ------------------------------------------------------------- messages

    void syncMessagesVisibility() {
        boolean popoverOpen = pickerCard.getVisibility() == VISIBLE
                || settingsCard.getVisibility() == VISIBLE
                || plusMenu.getVisibility() == VISIBLE
                || (dotsMenu != null && dotsMenu.getVisibility() == VISIBLE)
                || effortMenu.getVisibility() == VISIBLE;
        int count = messages.getChildCount();
        for (int i = 0; i < count; i++)
            messages.getChildAt(i).setVisibility(VISIBLE);
        boolean showSheet = !minimised && !popoverOpen && historyExpanded;
        if (messagesScroll.getParent() instanceof View) {
            ((View) messagesScroll.getParent()).setVisibility(showSheet ? VISIBLE : GONE);
        }
        if (headerRow != null) headerRow.setVisibility(showSheet ? VISIBLE : GONE);
        boolean show = showSheet && count > 0;
        messagesScroll.setVisibility(show ? VISIBLE : GONE);
        emptyLabel.setVisibility(showSheet && count == 0 ? VISIBLE : GONE);
    }

    private void renderMessage(String who, String text, boolean animate, boolean error) {
        Context c = getContext();
        boolean user = who != null && (who.equalsIgnoreCase("you") || who.equalsIgnoreCase("user"));
        LinearLayout bubble = new LinearLayout(c);
        bubble.setOrientation(VERTICAL);
        bubble.setPadding(dp(11), dp(8), dp(11), dp(8));
        TextView body = text(text == null ? "" : text, 14, false);
        body.setLineSpacing(0f, 1.35f);
        body.setTextIsSelectable(true);
        body.setMaxWidth(Math.round(getResources().getDisplayMetrics().widthPixels * 0.78f));
        bubble.addView(body);
        if (error) {
            TextView retry = text("Retry", 13, true);
            retry.setPadding(dp(10), dp(8), dp(10), dp(8));
            retry.setContentDescription("Retry last question");
            retry.setClickable(true);
            retry.setFocusable(true);
            primaryTexts.add(retry);
            retry.setOnClickListener(v -> retryLast());
            bubble.addView(retry);
        }
        bubble.setContentDescription((user ? "You: " : "AI Assist: ") + body.getText());
        bubble.setOnLongClickListener(v -> {
            copyText("Study Lab message", body.getText().toString());
            toast("Copied");
            return true;
        });
        LinearLayout wrap = row(c);
        wrap.setGravity(user ? Gravity.END : Gravity.START);
        if (!user) {
            FrameLayout avatar = new FrameLayout(c);
            avatar.setTag("avatar");
            cards.add(avatar);
            IconView spark = new IconView(c, "spark", 0);
            primaryIcons.add(spark);
            avatar.addView(spark, new FrameLayout.LayoutParams(dp(13), dp(13), Gravity.CENTER));
            LayoutParams avLp = new LayoutParams(dp(24), dp(24));
            avLp.rightMargin = dp(6);
            avLp.topMargin = dp(3);
            wrap.addView(avatar, avLp);
        }
        LayoutParams lp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(4);
        lp.bottomMargin = dp(4);
        wrap.addView(bubble, lp);
        messages.addView(wrap, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bubbles.add(new View[]{bubble, body, user ? bubble : null, error ? bubble : null});
        syncMessagesVisibility();
        applyTheme();
        if (animate) animateIn(wrap, dp(10));
        messagesScroll.post(() -> messagesScroll.smoothScrollTo(0,
                Math.max(0, messages.getHeight() - messagesScroll.getHeight())));
    }

    // ------------------------------------------------- close / minimise / dots

    public void closePanel() {
        addLog("tap", "Close Assist");
        if (hooks != null && hooks.onCloseRequested()) return;
        // Web collapse: shrink toward the bottom-right FAB corner.
        setPivotX(getWidth());
        setPivotY(getHeight());
        animate().alpha(0f).scaleX(0.1f).scaleY(0.1f)
                .translationY(-getHeight() * 0.35f)
                .setDuration(reducedMotion() ? 0 : 350)
                .withEndAction(() -> {
                    ViewGroup parent = (ViewGroup) getParent();
                    if (parent != null) {
                        parent.removeView(this);
                        restoreBottomChrome(parent);
                    }
                    setAlpha(1f);
                    setScaleX(1f);
                    setScaleY(1f);
                    setTranslationY(0f);
                    setMinimised(false);
                }).start();
    }

    private void restoreBottomChrome(ViewGroup parent) {
        for (int i = 0; i < parent.getChildCount(); i++) {
            View child = parent.getChildAt(i);
            if (child instanceof BoardView) continue;
            ViewGroup.LayoutParams lp = child.getLayoutParams();
            if (lp instanceof FrameLayout.LayoutParams
                    && (((FrameLayout.LayoutParams) lp).gravity & Gravity.BOTTOM) != 0
                    && child.getVisibility() == GONE)
                child.setVisibility(VISIBLE);
        }
        toolbarShown = false;
        setTranslationY(0f);
    }

    public void setMinimised(boolean mini) {
        minimised = mini;
        int vis = mini ? GONE : VISIBLE;
        composerWrap.setVisibility(vis);
        if (modeRow != null) modeRow.setVisibility(vis);
        if (shelfScroll != null) shelfScroll.setVisibility(vis);
        extraShelf.setVisibility(GONE);
        if (mini) {
            hidePopovers();
            queueCard.setVisibility(GONE);
            statusLabel.setVisibility(GONE);
        } else {
            refreshQueueUi();
            animateIn(composerWrap, dp(10));
        }
        expandBtn.setVisibility(mini ? VISIBLE : GONE);
        syncMessagesVisibility();
        addLog("tap", mini ? "Minimise Assist" : "Expand Assist");
    }

    /** Dots: show/hide the native bottom board toolbar (web behaviour). */
    private void toggleBoardToolbar() {
        toolbarShown = !toolbarShown;
        addLog("tap", "Toolbar dots " + (toolbarShown ? "show" : "hide"));
        if (hooks != null && hooks.onToolbarToggleRequested(toolbarShown)) return;
        ViewGroup parent = (ViewGroup) getParent();
        View toolbar = null;
        if (parent != null)
            for (int i = 0; i < parent.getChildCount(); i++) {
                View child = parent.getChildAt(i);
                if ("Board tools".equals(String.valueOf(child.getContentDescription())))
                    toolbar = child;
            }
        final View boardToolbar = toolbar;
        if (boardToolbar == null) {
            showStatus("Board toolbar is not available here");
            toolbarShown = false;
            return;
        }
        if (toolbarShown) {
            boardToolbar.setVisibility(VISIBLE);
            boardToolbar.setAlpha(0f);
            boardToolbar.setTranslationX(dp(40));
            boardToolbar.animate().alpha(1f).translationX(0f)
                    .setDuration(reducedMotion() ? 0 : 320).start();
            animate().translationY(-dp(54))
                    .setDuration(reducedMotion() ? 0 : 320).start();
        } else {
            boardToolbar.animate().alpha(0f).translationX(dp(40))
                    .setDuration(reducedMotion() ? 0 : 320)
                    .withEndAction(() -> boardToolbar.setVisibility(GONE)).start();
            animate().translationY(0f)
                    .setDuration(reducedMotion() ? 0 : 320).start();
        }
    }

    @Override protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        startHintCycle();
        if (busy) {
            trace.start();
            handler.postDelayed(busyTicker, 1000);
        }
        if (micPendingPermission) checkMicPermissionResume();
        if (!reducedMotion()) {
            setAlpha(0f);
            setTranslationY(dp(18));
            animate().alpha(1f).translationY(toolbarShown ? -dp(54) : 0f)
                    .setDuration(260)
                    .setInterpolator(new PathInterpolator(0.2f, 0.7f, 0.2f, 1f))
                    .start();
        }
    }

    @Override protected void onDetachedFromWindow() {
        handler.removeCallbacks(busyTicker);
        handler.removeCallbacks(hideStatus);
        if (hintAnimator != null) hintAnimator.cancel();
        trace.stop();
        stopMic();
        if (recognizer != null) {
            recognizer.destroy();
            recognizer = null;
        }
        super.onDetachedFromWindow();
    }

    @Override public void onWindowFocusChanged(boolean hasWindowFocus) {
        super.onWindowFocusChanged(hasWindowFocus);
        if (hasWindowFocus && micPendingPermission) checkMicPermissionResume();
    }

    boolean reducedMotion() {
        try {
            return Settings.Global.getFloat(getContext().getContentResolver(),
                    Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f;
        } catch (Exception e) {
            return false;
        }
    }

    void animateIn(View v, int dy) {
        if (v == null || reducedMotion()) return;
        v.setAlpha(0f);
        v.setTranslationY(dy);
        v.animate().alpha(1f).translationY(0f).setDuration(260)
                .setInterpolator(new PathInterpolator(0.2f, 0.7f, 0.2f, 1f)).start();
    }

    private final Runnable hideStatus = this::hideStatusNow;

    private void hideStatusNow() {
        if (!busy && statusLabel != null) statusLabel.setVisibility(GONE);
    }

    void showStatus(String msg) {
        statusLabel.setText(msg);
        statusLabel.setVisibility(VISIBLE);
        handler.removeCallbacks(hideStatus);
        if (!busy) handler.postDelayed(hideStatus, 3500);
    }

    void toast(String msg) {
        Toast.makeText(getContext(), msg, Toast.LENGTH_SHORT).show();
    }

    void focusComposer() {
        composer.requestFocus();
        InputMethodManager imm = (InputMethodManager)
                getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm != null) imm.showSoftInput(composer, InputMethodManager.SHOW_IMPLICIT);
    }

    // ------------------------------------------------------------- composer

    private void layoutComposerControls(boolean expanded) {
        composerExpanded = true;
        composerTopRow.removeAllViews();
        composerBottomRow.removeAllViews();
        composerBottomRow.setVisibility(VISIBLE);
        LayoutParams inputLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        composerTopRow.addView(composer, inputLp);
        LayoutParams clipLp = new LayoutParams(dp(36), dp(36));
        clipLp.gravity = Gravity.CENTER_VERTICAL;
        composerBottomRow.addView(clipBtn, clipLp);
        View sp = new View(getContext());
        composerBottomRow.addView(sp, new LayoutParams(0, 1, 1f));
        addRightControls(composerBottomRow);
    }

    private void addRightControls(LinearLayout rowLayout) {
        rowLayout.addView(queueBtn, new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LayoutParams micLp = new LayoutParams(dp(36), dp(36));
        micLp.gravity = Gravity.CENTER_VERTICAL;
        rowLayout.addView(micBtn, micLp);
        LayoutParams sendLp = new LayoutParams(dp(36), dp(36));
        sendLp.leftMargin = dp(6);
        rowLayout.addView(sendBtn, sendLp);
    }

    private void updateComposerLayout() {
        composer.setGravity(Gravity.TOP | Gravity.START);
    }

    private void updateSendState() {
        if (sendIcon == null) return;
        boolean hasText = !composer.getText().toString().trim().isEmpty();
        sendIcon.name = busy ? "stop" : "send";
        sendIcon.invalidate();
        sendBtn.setContentDescription(busy ? "Stop" : "Send");
        sendBtn.setEnabled(busy || hasText);
        queueBtn.setVisibility(busy && hasText ? VISIBLE : GONE);
        applySendColours(hasText);
    }

    private void applySendColours(boolean hasText) {
        boolean active = busy || hasText;
        int fill = active ? (dark ? 0xFFAC91EE : 0xFF7559B5) : cSendDisabled;
        int ink = active ? (dark ? 0xFF17122A : 0xFFFFFFFF) : cSendIconOff;
        sendBtn.setBackground(rounded(fill, 0, 999));
        sendIcon.setColor(ink);
        sendRing.fraction = contextPercent() / 100f;
        sendRing.color = dark ? 0xFFB8A2F1 : 0xFF7355AD;
        sendRing.track = 0x00000000;
        sendRing.invalidate();
    }

    private void updateContextMeter() {
        int pct = contextPercent();
        if (contextLabel != null) contextLabel.setText(pct + "%");
        if (contextBar != null) {
            contextBar.fraction = pct / 100f;
            contextBar.color = cAccent;
            contextBar.track = cBorder;
            contextBar.invalidate();
        }
        if (sendRing != null) {
            sendRing.fraction = pct / 100f;
            sendRing.invalidate();
        }
    }

    private int contextPercent() {
        ProviderRouter.Chat chat = store.active();
        return chat == null ? 0 : ProviderRouter.contextPercent(chat.messages, 128000);
    }

    private String routeLabel() {
        Route r = Route.parse(route);
        return (r == null ? route : r.label()) + " / " + model;
    }

    private void startHintCycle() {
        if (reducedMotion() || (hintAnimator != null && hintAnimator.isRunning())) return;
        hintAnimator = ValueAnimator.ofFloat(0.35f, 1f, 0.35f);
        hintAnimator.setDuration(4200);
        hintAnimator.setRepeatCount(ValueAnimator.INFINITE);
        hintAnimator.addUpdateListener(a -> {
            if (composer.getText().length() == 0)
                composer.setHintTextColor(withAlpha(cPlaceholder,
                        (Float) a.getAnimatedValue()));
        });
        hintAnimator.start();
    }

    static int withAlpha(int color, float alpha) {
        return Color.argb(Math.round(255 * alpha), Color.red(color),
                Color.green(color), Color.blue(color));
    }

    // ------------------------------------------------------------- plus menu

    private LinearLayout buildPlusMenu(Context c) {
        LinearLayout menu = menuCard(c);
        menu.addView(menuRow(c, "attach", "Attach a text file", v -> {
            hidePopovers();
            attachDialog();
        }));
        menu.addView(menuRow(c, "wand", "Refine prompt", v -> {
            hidePopovers();
            refinePrompt();
        }));
        menu.addView(menuRow(c, "slash", "Slash commands", v -> {
            hidePopovers();
            String t = composer.getText().toString();
            if (!t.startsWith("/")) composer.setText("/" + t);
            composer.setSelection(composer.getText().length());
            focusComposer();
            updateSlashVisibility();
        }));
        menu.setVisibility(GONE);
        return menu;
    }

    private void refinePrompt() {
        String t = composer.getText().toString().trim();
        if (t.isEmpty()) {
            showStatus("Type a topic first…");
            focusComposer();
            return;
        }
        String refined = "Teach me step by step in simple words, with one example: " + t;
        composer.setText(refined);
        composer.setSelection(refined.length());
        addLog("tap", "Refine prompt");
        focusComposer();
    }

    private void attachDialog() {
        if (hooks != null && hooks.onAttachTextFileRequested()) return;
        String[] options = {"Paste from clipboard", "Type / paste text",
                "Insert image on board"};
        new AlertDialog.Builder(getContext())
                .setTitle("Attach a text file")
                .setItems(options, (d, which) -> {
                    if (which == 0) {
                        ClipboardManager cm = (ClipboardManager) getContext()
                                .getSystemService(Context.CLIPBOARD_SERVICE);
                        CharSequence clip = cm != null && cm.hasPrimaryClip()
                                && cm.getPrimaryClip() != null
                                && cm.getPrimaryClip().getItemCount() > 0
                                ? cm.getPrimaryClip().getItemAt(0).coerceToText(getContext())
                                : null;
                        if (clip == null || clip.length() == 0)
                            showStatus("Clipboard is empty");
                        else attachText("clipboard text", clip.toString());
                    } else if (which == 1) {
                        EditText input = new EditText(getContext());
                        input.setHint("Paste file contents (.txt .md .json .csv .js .py .html .css)");
                        input.setMinLines(4);
                        input.setGravity(Gravity.TOP | Gravity.START);
                        new AlertDialog.Builder(getContext())
                                .setTitle("Attach text")
                                .setView(input)
                                .setPositiveButton("Attach", (d2, w) ->
                                        attachText("pasted text", input.getText().toString()))
                                .setNegativeButton("Cancel", null)
                                .show();
                    } else if (listener != null) {
                        addLog("tap", "Insert image on board");
                        listener.onAttach();
                    }
                })
                .show();
    }

    private LinearLayout buildSlashMenu(Context c) {
        LinearLayout menu = menuCard(c);
        for (String[] s : SLASH) {
            LinearLayout r = row(c);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(dp(48));
            r.setPadding(dp(12), dp(6), dp(12), dp(6));
            r.setContentDescription(s[0] + " " + s[1]);
            r.setClickable(true);
            r.setFocusable(true);
            LinearLayout texts = new LinearLayout(c);
            texts.setOrientation(VERTICAL);
            TextView name = text(s[0], 14, true);
            primaryTexts.add(name);
            texts.addView(name);
            TextView desc = text(s[1], 12, false);
            mutedTexts.add(desc);
            texts.addView(desc);
            r.addView(texts);
            r.setOnClickListener(v -> {
                String rest = composer.getText().toString()
                        .replaceFirst("^/\\S*\\s?", "");
                composer.setText(s[0] + " " + rest);
                composer.setSelection(composer.getText().length());
                slashMenu.setVisibility(GONE);
                focusComposer();
            });
            menu.addView(r);
        }
        menu.setVisibility(GONE);
        return menu;
    }

    private void updateSlashVisibility() {
        String t = composer.getText().toString();
        boolean show = t.startsWith("/") && !t.contains(" ") && !t.contains("\n")
                && !minimised;
        if (show && slashMenu.getVisibility() != VISIBLE) {
            slashMenu.setVisibility(VISIBLE);
            animateIn(slashMenu, dp(6));
            syncMessagesVisibility();
        } else if (!show && slashMenu.getVisibility() == VISIBLE) {
            slashMenu.setVisibility(GONE);
            syncMessagesVisibility();
        }
    }

    // ------------------------------------------------------------------ mic

    private void toggleMic() {
        addLog("tap", "Mic");
        if (listening) {
            stopMic();
            showStatus("Stopped listening");
            return;
        }
        if (getContext().checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            micPendingPermission = true;
            if (getContext() instanceof Activity)
                ((Activity) getContext()).requestPermissions(
                        new String[]{android.Manifest.permission.RECORD_AUDIO},
                        REQ_AUDIO_PANEL);
            showStatus("Allow microphone, then tap mic again");
            return;
        }
        startMic(true);
    }

    private void checkMicPermissionResume() {
        if (!micPendingPermission) return;
        if (getContext().checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED) {
            micPendingPermission = false;
            startMic(true);
        }
    }

    private void startMic(boolean preferOffline) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            showStatus("Voice input is not supported in this browser.");
            return;
        }
        try {
            if (recognizer == null) {
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onReadyForSpeech(Bundle b) {
                        listening = true;
                        applyTheme();
                        showStatus("Listening… tap mic again to stop");
                    }
                    public void onBeginningOfSpeech() { }
                    public void onRmsChanged(float v) { }
                    public void onBufferReceived(byte[] b) { }
                    public void onEndOfSpeech() { }
                    public void onPartialResults(Bundle b) { }
                    public void onEvent(int t, Bundle b) { }
                    public void onResults(Bundle b) {
                        listening = false;
                        applyTheme();
                        ArrayList<String> r = b.getStringArrayList(
                                SpeechRecognizer.RESULTS_RECOGNITION);
                        if (r != null && !r.isEmpty()) {
                            // Never auto-send: transcript lands in the
                            // composer; Queue/Send is the user's tap.
                            appendComposerText(r.get(0));
                            addLog("info", "Voice transcript added to composer");
                            showStatus(busy ? "Tap Queue to send after this reply"
                                    : "Tap send when ready");
                        } else showStatus("Did not catch that");
                    }
                    public void onError(int err) {
                        listening = false;
                        applyTheme();
                        if ((err == SpeechRecognizer.ERROR_NETWORK
                                || err == SpeechRecognizer.ERROR_NETWORK_TIMEOUT
                                || err == SpeechRecognizer.ERROR_SERVER
                                || err == SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE)
                                && !micOnlineRetry) {
                            micOnlineRetry = true;
                            startMic(false);
                            return;
                        }
                        if (err == SpeechRecognizer.ERROR_NO_MATCH
                                || err == SpeechRecognizer.ERROR_SPEECH_TIMEOUT)
                            showStatus("Did not catch that");
                        else if (err == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)
                            showStatus("Microphone permission needed");
                        else showStatus("Speech unavailable (" + err + ")");
                    }
                });
            }
            micOnlineRetry = !preferOffline;
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN");
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
            i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, preferOffline);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            listening = true;
            applyTheme();
            recognizer.startListening(i);
        } catch (Exception e) {
            listening = false;
            applyTheme();
            showStatus("Voice input is not supported in this browser.");
        }
    }

    private void stopMic() {
        if (recognizer != null && listening) {
            try { recognizer.stopListening(); } catch (Exception ignored) { }
        }
        listening = false;
    }

    // ----------------------------------------------------------------- shelf


    // ------------------------------------------------- dark-glass chat sheet header (shown on orb tap)
    private boolean assistDockedFlag = false;
    private TextView shelfContextLabel;
    private IconView gearIconRef, globeIconRef;
    private LinearLayout buildHeader(Context c) {
        LinearLayout bar = row(c);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(0x00000000);
        bar.setPadding(dp(12), dp(8), dp(6), dp(6));
        headerTitle = text("Board On — AI can draw with all board tools.", 12, true);
        headerTitle.setTextColor(0xFFACB8CB);
        headerTitle.setSingleLine(true);
        headerTitle.setEllipsize(TextUtils.TruncateAt.END);
        bar.addView(headerTitle, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        headerSub = text("", 10, false);
        headerSub.setVisibility(GONE);
        // Mode switcher (compact AI/Kaju)
        bar.addView(buildModeToggle(c));
        FrameLayout closeBtn = smallIconBtnFrame(c, "close", "Collapse chat thread");
        ((IconView) closeBtn.getChildAt(0)).setColor(0xFFACB8CB);
        closeBtn.setOnClickListener(v -> {
            historyExpanded = false;
            syncMessagesVisibility();
            applyTheme();
        });
        bar.addView(closeBtn, new LayoutParams(dp(36), dp(36)));
        return bar;
    }

    private LinearLayout buildEditorialNavBar(Context c) {
        LinearLayout bar = row(c);
        bar.setVisibility(GONE);
        return bar;
    }

    /** Small square AI/Kaju toggle inside expanded chat sheet header. */
    private LinearLayout buildModeToggle(Context c) {
        LinearLayout bar = row(c);
        bar.setBackground(rounded(0xFF262D3E, 0xFF3A4358, 8));
        bar.setPadding(dp(2), dp(2), dp(2), dp(2));
        bar.setContentDescription("Switch AI Assist or Talk to Kaju");
        aiModeBtn = modeCell(c, "robot", "AI Assist");
        aiModeIcon = (IconView) aiModeBtn.getChildAt(0);
        aiModeBtn.setOnClickListener(v -> setTalkKaju(false));
        kajuModeBtn = modeCell(c, "kaju", "Talk to Kaju");
        kajuModeIcon = (IconView) kajuModeBtn.getChildAt(0);
        kajuModeBtn.setOnClickListener(v -> setTalkKaju(true));
        bar.addView(aiModeBtn, new LayoutParams(dp(26), dp(26)));
        LayoutParams klp = new LayoutParams(dp(26), dp(26));
        klp.leftMargin = dp(2);
        bar.addView(kajuModeBtn, klp);
        LayoutParams lp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(4);
        bar.setLayoutParams(lp);
        return bar;
    }
    private FrameLayout modeCell(Context c, String icon, String desc) {
        FrameLayout cell = new FrameLayout(c);
        cell.setContentDescription(desc);
        cell.setClickable(true);
        cell.setFocusable(true);
        IconView iv = new IconView(c, icon, 0);
        cell.addView(iv, new FrameLayout.LayoutParams(dp(16), dp(16), Gravity.CENTER));
        return cell;
    }

    private void openInCardSettings(String page) {
        hidePopovers();
        composerTopRow.setVisibility(GONE);
        composerBottomRow.setVisibility(GONE);
        if (orbBtn != null) orbBtn.setVisibility(GONE);
        settingsCard.setVisibility(VISIBLE);
        showSettingsPage(page);
        animateIn(settingsCard, dp(6));
        syncMessagesVisibility();
        applyTheme();
    }

    private LinearLayout buildShelf(Context c) {
        // Spec §2.4 Tier 2 tucked under-shelf (#1B2331, padding 6dp 7dp, 0dp top / 12dp bottom):
        // [Gear 33x26]  [Globe 33x26]  ....................  [Meta ∞]
        LinearLayout bar = row(c);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(6), dp(12), dp(6), dp(7));
        bar.setTag("shelf");
        cards.add(bar);

        // 1. Gear / Settings icon (transforms INSIDE .bd-card into 4-column pill grid)
        FrameLayout gear = shelfIconBtn(c, "gear", "Settings, chats, and live log");
        gearIconRef = (IconView) gear.getChildAt(0);
        gearIconRef.setLayoutParams(new FrameLayout.LayoutParams(dp(17), dp(17), Gravity.CENTER));
        gear.setOnClickListener(v -> {
            addLog("tap", "Settings gear");
            if (settingsCard.getVisibility() == VISIBLE) hidePopovers();
            else openInCardSettings("grid");
        });
        gearBtnRef = gear;
        bar.addView(gear, new LayoutParams(dp(33), dp(26)));

        // 2. Globe / Web Search icon (#B8A2F1 lavender when ON, #ACB8CB when OFF)
        FrameLayout globe = shelfIconBtn(c, "globe", "Web search on or off");
        globeIconRef = (IconView) globe.getChildAt(0);
        globeIconRef.setLayoutParams(new FrameLayout.LayoutParams(dp(17), dp(17), Gravity.CENTER));
        globe.setSelected(settings.webSearch);
        globe.setOnClickListener(v -> {
            settings.webSearch = !settings.webSearch;
            globe.setSelected(settings.webSearch);
            saveSettings(); syncSettingsChecks();
            addLog("info", "Web search " + (settings.webSearch ? "on" : "off"));
            showStatus("Web search " + (settings.webSearch ? "on" : "off"));
            applyTheme();
        });
        globeBtnRef = globe;
        LayoutParams glp = new LayoutParams(dp(33), dp(26));
        glp.leftMargin = dp(4);
        bar.addView(globe, glp);

        bar.addView(spacer(c));

        // 3. Meta Infinity logo only (model text hidden on mobile)
        LinearLayout modelChipLocal = row(c);
        modelChipLocal.setGravity(Gravity.CENTER);
        modelChipLocal.setPadding(dp(6), dp(2), dp(6), dp(2));
        modelChipLocal.setContentDescription("Meta model, effort, and board mode");
        modelChipLocal.setClickable(true);
        modelChipLocal.setFocusable(true);
        metaIconRef = new IconView(c, "meta", 0xFFE5EAF3);
        modelChipLocal.addView(metaIconRef, new LayoutParams(dp(20), dp(20)));
        TextView name = text("", 11, false);
        name.setVisibility(GONE);
        modelNameRef = name;
        modelChipLocal.addView(name);
        modelChipLocal.setOnClickListener(v -> {
            addLog("tap", "Meta infinity");
            if (pickerCard.getVisibility() == VISIBLE) hidePopovers();
            else showPicker();
        });
        modelChipRef = modelChipLocal;
        bar.addView(modelChipLocal, new LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(26)));

        // Hidden label refs kept valid for applyTheme()/sync calls
        boardToggleRef = text("Board On", 11, true);
        boardToggleRef.setVisibility(GONE);
        shelfContextLabel = text("~0%", 11, false);
        shelfContextLabel.setVisibility(GONE);
        shelfEffortLabel = text("Low", 11, false);
        shelfEffortLabel.setVisibility(GONE);

        return bar;
    }

    private LinearLayout buildDotsMenu(Context c) {
        LinearLayout menu = menuCard(c);
        menu.addView(menuRow(c, "robot", "AI Assist", v -> {
            hidePopovers(); setTalkKaju(false);
        }));
        menu.addView(menuRow(c, "kaju", "Talk to Kaju", v -> {
            hidePopovers(); setTalkKaju(true);
        }));
        menu.addView(menuRow(c, "meta", "Choose model", v -> {
            hidePopovers(); if (!talkKaju) showPicker();
            else showStatus("Models are in AI Assist");
        }));
        menu.addView(menuRow(c, "newchat", "New chat", v -> {
            hidePopovers(); newChat();
        }));
        LinearLayout boardRow = menuRow(c, "board", "Board On",
                v -> { setBoardOn(!boardOn); applyTheme(); });
        dotsBoardLabel = (TextView) boardRow.getChildAt(1);
        menu.addView(boardRow);
        LinearLayout effortRow = menuRow(c, "spark", "Effort: Low", v -> {
            if (busy) { showStatus("Effort is locked while replying"); return; }
            togglePopover(effortMenu);
        });
        dotsEffortLabel = (TextView) effortRow.getChildAt(1);
        menu.addView(effortRow);
        menu.addView(menuRow(c, "globe", "Web search on/off", v -> {
            settings.webSearch = !settings.webSearch;
            saveSettings(); syncSettingsChecks();
            addLog("info", "Web search " + (settings.webSearch ? "on" : "off"));
            showStatus("Web search " + (settings.webSearch ? "on" : "off"));
            hidePopovers(); applyTheme();
        }));
        menu.addView(menuRow(c, "gear", "Settings", v -> openInCardSettings("grid")));
        LinearLayout ctxRow = menuRow(c, "log", "Context 0%",
                v -> showStatus("Context used: " + contextPercent() + "%"));
        dotsContextLabel = (TextView) ctxRow.getChildAt(1);
        menu.addView(ctxRow);
        menu.addView(menuRow(c, "menu", "Board toolbar", v -> {
            hidePopovers();
            toggleBoardToolbar();
        }));
        menu.addView(menuRow(c, "chevron", "Minimise Assist", v -> {
            hidePopovers();
            setMinimised(true);
        }));
        menu.addView(menuRow(c, "close", "Close Assist", v -> {
            hidePopovers();
            closePanel();
        }));
        menu.setVisibility(GONE);
        return menu;
    }

    void setBoardOn(boolean on) {
        boardOn = on;
        persistPickerState();
        addLog("info", "Board " + (on ? "On" : "Off"));
        showStatus(on ? "Board On — AI can draw with all board tools."
                : "Board Off — plain chat only.");
        applyTheme();
    }

    // ---------------------------------------------------------------- picker

    private LinearLayout buildPicker(Context c) {
        LinearLayout card = card(c, 12);
        card.setTag("dark-popover");
        card.setPadding(dp(6), dp(6), dp(6), dp(6));
        LinearLayout head = row(c);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setPadding(dp(10), dp(4), dp(4), dp(4));
        TextView title = text("Meta · Board", 13, true);
        primaryTexts.add(title);
        head.addView(title, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        TextView boardPill = text(boardOn ? "Board On" : "Board Off", 11, true);
        boardPill.setPadding(dp(10), dp(4), dp(10), dp(4));
        boardPill.setBackground(rounded(boardOn ? 0xFFA8A5FF : 0xFF283244, 0, 999));
        boardPill.setTextColor(boardOn ? 0xFF14161F : 0xFFACB8CB);
        boardPill.setClickable(true);
        boardPill.setOnClickListener(v -> {
            setBoardOn(!boardOn);
            boardPill.setText(boardOn ? "Board On" : "Board Off");
            boardPill.setBackground(rounded(boardOn ? 0xFFA8A5FF : 0xFF283244, 0, 999));
            boardPill.setTextColor(boardOn ? 0xFF14161F : 0xFFACB8CB);
        });
        head.addView(boardPill);
        View close = smallIconBtn(c, "close", "Close model picker");
        close.setOnClickListener(v -> hidePopovers());
        head.addView(close);
        card.addView(head);

        LinearLayout list = new LinearLayout(c);
        list.setOrientation(VERTICAL);
        View currentHeader = null;
        for (String[] e : CATEGORIES) {
            if (!e[0].isEmpty()) {
                TextView header = text(e[0], 11, false);
                header.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
                header.setLetterSpacing(0.12f);
                header.setIncludeFontPadding(false);
                header.setPadding(dp(12), dp(14), dp(12), dp(6));
                mutedTexts.add(header);
                currentHeader = header;
                list.addView(header);
            }
            Row r = new Row();
            r.headerView = currentHeader;
            r.route = e[1];
            r.model = e[2];
            r.view = row(c);
            r.view.setGravity(Gravity.CENTER_VERTICAL);
            r.view.setMinimumHeight(dp(52));
            r.view.setPadding(dp(12), dp(6), dp(28), dp(6));
            r.view.setContentDescription(e[3]);
            r.view.setClickable(true);
            r.view.setFocusable(true);
            LinearLayout texts = new LinearLayout(c);
            texts.setOrientation(VERTICAL);
            r.name = text(e[3], 13, false);
            r.name.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
            r.name.setIncludeFontPadding(false);
            r.name.setSingleLine(true);
            r.name.setEllipsize(TextUtils.TruncateAt.END);
            TextView sub = text(e[4], 11, false);
            r.sub = sub;
            r.defaultSub = e[4];
            sub.setIncludeFontPadding(false);
            sub.setSingleLine(true);
            sub.setEllipsize(TextUtils.TruncateAt.END);
            mutedTexts.add(sub);
            texts.addView(r.name);
            LayoutParams subLp = new LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            subLp.topMargin = dp(2);
            texts.addView(sub, subLp);
            r.view.addView(texts, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            r.check = new IconView(c, "check", 0);
            LayoutParams checkLp = new LayoutParams(dp(14), dp(14));
            checkLp.leftMargin = dp(8);
            r.view.addView(r.check, checkLp);
            r.view.setOnClickListener(v -> pickModel(r));
            rows.add(r);
            list.addView(r.view, new LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        }
        ScrollView scroll = new CappedScrollView(c,
                Math.round(getResources().getDisplayMetrics().heightPixels * 0.52f));
        scroll.setVerticalScrollBarEnabled(false);
        scroll.addView(list, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(scroll, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View divider = new View(c);
        divider.setTag("divider");
        cards.add(divider);
        LayoutParams divLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1) / 2));
        divLp.topMargin = dp(8);
        card.addView(divider, divLp);
        TextView effortTitle = text("Reasoning effort", 12, false);
        effortTitle.setPadding(dp(10), dp(10), dp(10), dp(6));
        mutedTexts.add(effortTitle);
        card.addView(effortTitle);
        LinearLayout segment = row(c);
        segment.setPadding(dp(3), dp(3), dp(3), dp(3));
        segment.setTag("segment");
        cards.add(segment);
        for (int i = 0; i < EFFORTS.length; i++) {
            final String value = EFFORTS[i];
            TextView b = text(EFFORT_LABELS[i], 11, false);
            b.setGravity(Gravity.CENTER);
            b.setMinimumHeight(dp(36));
            b.setTag(value);
            b.setContentDescription("Reasoning effort " + EFFORT_LABELS[i]);
            b.setClickable(true);
            b.setFocusable(true);
            b.setOnClickListener(v -> setEffort(value));
            effortBtns.add(b);
            LayoutParams segLp = new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) segLp.leftMargin = dp(3);
            segment.addView(b, segLp);
        }
        card.addView(segment, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return card;
    }

    private void pickModel(Row r) {
        if (busy) {
            showStatus("Model is locked while replying");
            return;
        }
        if (r.unavailable) {
            showStatus("Add API key in Model settings");
            addLog("info", "Picked unavailable " + r.route + "/" + r.model);
            return;
        }
        route = r.route;
        model = r.model;
        persistPickerState();
        loadSettingsForModel();
        refreshSettingsUi(true);
        advancedDirty = false;
        addLog("info", "Picked " + routeLabel() + " (no fallback)");
        if (route.startsWith("META") || route.equals("AUTO"))
            showStatus("Assist will use " + model + " via Cloudflare /api/meta.");
        else showStatus("Assist will use " + routeLabel());
        hidePopovers();
        applyTheme();
    }

    void setEffort(String value) {
        if (busy) {
            showStatus("Effort is locked while replying");
            return;
        }
        effort = value;
        persistPickerState();
        addLog("info", "Effort " + value);
        applyTheme();
    }

    private LinearLayout buildEffortMenu(Context c) {
        LinearLayout menu = menuCard(c);
        menu.setTag("dark-popover");
        TextView heading = text("REASONING EFFORT", 10, true);
        heading.setTextColor(0xFFACB8CB);
        heading.setLetterSpacing(0.06f);
        heading.setPadding(dp(10), dp(8), dp(10), dp(2));
        mutedTexts.add(heading);
        menu.addView(heading);
        TextView caption = text("Faster to deeper reasoning", 11, false);
        caption.setPadding(dp(10), 0, dp(10), dp(6));
        mutedTexts.add(caption);
        menu.addView(caption);
        for (int i = 0; i < EFFORTS.length; i++) {
            final String value = EFFORTS[i];
            LinearLayout r = row(c);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(dp(44));
            r.setPadding(dp(10), dp(9), dp(10), dp(9));
            r.setContentDescription("Reasoning effort " + EFFORT_LABELS[i]);
            r.setClickable(true);
            r.setFocusable(true);
            TextView label = text(EFFORT_LABELS[i], 13, false);
            label.setTag(value);
            effortBtns.add(label);
            r.addView(label, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            IconView check = new IconView(c, "check", 0);
            check.setTag("effort-check:" + value);
            primaryIcons.add(check);
            r.addView(check, new LayoutParams(dp(14), dp(14)));
            r.setOnClickListener(v -> {
                setEffort(value);
                hidePopovers();
            });
            menu.addView(r);
        }
        menu.setVisibility(GONE);
        return menu;
    }

    private void refreshPickerSubs() {
        for (Row r : rows) {
            Route rt = Route.parse(r.route);
            boolean needsKey = rt != null && rt.requiresUserKey();
            boolean verified = !needsKey || isProviderVerified(providerForRoute(r.route));
            r.unavailable = needsKey && !verified;
            r.sub.setText(r.unavailable ? ProviderRouter.ERROR_ADD_API_KEY : r.defaultSub);
            r.view.setAlpha(r.unavailable ? 0.45f : 1f);
            r.view.setSelected(r.route.equals(route) && r.model.equals(model));
            // Model group shows only after its API is added + verified.
            // Server routes (Auto / Meta via Cloudflare) need no user key.
            r.view.setVisibility(verified ? VISIBLE : GONE);
        }
        for (Row r : rows) {
            if (r.headerView == null) continue;
            boolean any = false;
            for (Row o : rows)
                if (o.headerView == r.headerView && o.view.getVisibility() == VISIBLE)
                    any = true;
            r.headerView.setVisibility(any ? VISIBLE : GONE);
        }
        applyTheme();
    }

    static String providerForRoute(String routeName) {
        if (routeName == null) return KEY_META;
        return switch (routeName) {
            case "GEMINI" -> KEY_GEMINI;
            case "CLAUDE" -> KEY_CLAUDE;
            case "OPENAI" -> KEY_OPENAI;
            default -> KEY_META;
        };
    }
    /** Local verification: key saved in Keystore and decrypts back.
     *  No network/model call, so no credits are spent verifying. */
    boolean isProviderVerified(String provider) {
        return provider != null && keys != null && keys.has(provider)
                && prefs.getBoolean("verified_" + provider, false);
    }
    private void initVerifiedKeys() {
        // Keys added before this update decrypt fine = verified locally.
        for (String p : SecureKeys.PROVIDERS)
            if (keys != null && keys.has(p)
                    && !prefs.contains("verified_" + p))
                prefs.edit().putBoolean("verified_" + p, true).apply();
    }
    /** Bottom model icon: AI mode only, and only when that provider's
     *  API key is added + verified. Kaju mode never shows a model. */
    boolean modelIconVisible() {
        return !talkKaju && isProviderVerified(providerForRoute(route));
    }

    private void scrollSelectedIntoView() {
        pickerScroll.post(() -> {
            for (Row r : rows) {
                if (r.route.equals(route) && r.model.equals(model)) {
                    pickerScroll.smoothScrollTo(0, Math.max(0, r.view.getTop() - dp(104)));
                    break;
                }
            }
        });
    }

    // -------------------------------------------------------------- popovers

    private void togglePopover(View v) {
        boolean show = v.getVisibility() != VISIBLE;
        hidePopovers();
        if (show) {
            v.setVisibility(VISIBLE);
            animateIn(v, dp(8));
            if (v == pickerCard) scrollSelectedIntoView();
        }
        syncMessagesVisibility();
        applyTheme();
    }

    void hidePopovers() {
        plusMenu.setVisibility(GONE);
        slashMenu.setVisibility(GONE);
        effortMenu.setVisibility(GONE);
        if (dotsMenu != null) dotsMenu.setVisibility(GONE);
        pickerCard.setVisibility(GONE);
        if (settingsCard != null && settingsCard.getVisibility() == VISIBLE) {
            settingsCard.setVisibility(GONE);
            composerTopRow.setVisibility(VISIBLE);
            composerBottomRow.setVisibility(VISIBLE);
            if (orbBtn != null) orbBtn.setVisibility(VISIBLE);
        }
        syncMessagesVisibility();
        applyTheme();
    }

    // -------------------------------------------------------------- settings

    private LinearLayout buildSettings(Context c) {
        // Spec §3: Lives directly inside .bd-card (no nested card border), padding 6dp 8dp
        LinearLayout card = new LinearLayout(c);
        card.setOrientation(VERTICAL);
        card.setPadding(dp(8), dp(6), dp(8), dp(6));
        LinearLayout head = row(c);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.setMinimumHeight(dp(16));
        FrameLayout back = smallIconBtnFrame(c, "back", "Back to settings");
        back.setVisibility(GONE);
        back.setOnClickListener(v -> showSettingsPage("grid"));
        settingsBackRef = back;
        head.addView(back);
        TextView title = text("Settings", 11, true);
        primaryTexts.add(title);
        settingsTitleRef = title;
        LayoutParams titleLp = new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleLp.leftMargin = dp(2);
        head.addView(title, titleLp);
        TextView stopBtn = text("Stop", 10, true);
        stopBtn.setPadding(dp(6), dp(2), dp(6), dp(2));
        stopBtn.setTextColor(0xFFB8A2F1);
        stopBtn.setContentDescription("Stop this turn");
        stopBtn.setClickable(true);
        stopBtn.setFocusable(true);
        stopBtn.setVisibility(GONE);
        stopBtn.setOnClickListener(v -> stop());
        settingsStopRef = stopBtn;
        head.addView(stopBtn);
        TextView close = text("×", 17, false);
        close.setGravity(Gravity.CENTER);
        close.setPadding(dp(8), dp(0), dp(4), dp(2));
        close.setContentDescription("Close settings");
        close.setClickable(true);
        close.setFocusable(true);
        mutedTexts.add(close);
        close.setOnClickListener(v -> {
            if (!"grid".equals(settingsPage)) showSettingsPage("grid");
            else hidePopovers();
        });
        head.addView(close);
        LayoutParams headLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        headLp.bottomMargin = dp(3);
        card.addView(head, headLp);

        LinearLayout pages = new LinearLayout(c);
        pages.setOrientation(VERTICAL);
        gridPageRef = buildGridPage(c);
        chatsPageRef = buildChatsPage(c);
        modelPageRef = buildModelPage(c);
        advancedPageRef = buildAdvancedPage(c);
        logPageRef = buildLogPage(c);
        storagePageRef = buildStoragePage(c);
        keysPageRef = buildKeysPage(c);
        for (LinearLayout page : new LinearLayout[]{gridPageRef, chatsPageRef,
                modelPageRef, advancedPageRef, logPageRef, storagePageRef, keysPageRef}) {
            page.setVisibility(page == gridPageRef ? VISIBLE : GONE);
            pages.addView(page);
        }
        ScrollView scroll = new CappedScrollView(c,
                Math.round(getResources().getDisplayMetrics().heightPixels * 0.46f));
        scroll.setVerticalScrollBarEnabled(false);
        scroll.addView(pages, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        card.addView(scroll, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return card;
    }

    private TextView[] settingsTabs;
    private static final int[] PILL_TINTS = {
            0xFFBA9BF4, // Board On/Off
            0xFF91C2E1, // Chats
            0xFF9BCFCB, // New chat
            0xFFC2AFD9, // Model settings
            0xFFC2AFD9, // Advanced
            0xFF8ABFC5, // Live log
            0xFFC2B4DD, // Storage
    };
    private final List<IconView> gridPillIcons = new ArrayList<>();
    private final List<View> gridPills = new ArrayList<>();

    void showSettingsPage(String page) {
        settingsPage = page;
        gridPage.setVisibility(page.equals("grid") ? VISIBLE : GONE);
        chatsPage.setVisibility(page.equals("chats") ? VISIBLE : GONE);
        modelPage.setVisibility(page.equals("model") ? VISIBLE : GONE);
        advancedPage.setVisibility(page.equals("advanced") ? VISIBLE : GONE);
        logPage.setVisibility(page.equals("log") ? VISIBLE : GONE);
        storagePage.setVisibility(page.equals("storage") ? VISIBLE : GONE);
        keysPage.setVisibility(page.equals("keys") ? VISIBLE : GONE);
        settingsBack.setVisibility(page.equals("grid") ? GONE : VISIBLE);
        settingsTitle.setText(switch (page) {
            case "chats" -> "Chats";
            case "model" -> "Model settings";
            case "advanced" -> "Advanced";
            case "log" -> "Live log";
            case "storage" -> "Storage";
            case "keys" -> "API keys";
            default -> "Settings";
        });
        if (page.equals("chats")) refreshChatsUi();
        if (page.equals("model")) refreshSettingsUi();
        if (page.equals("advanced")) refreshAdvancedUi();
        if (page.equals("log")) refreshLogUi();
        if (page.equals("storage")) refreshStorageLabel();
        if (page.equals("keys")) for (KeyRow kr : keyRows) refreshKeyStatus(kr);
        View shown = switch (page) {
            case "chats" -> chatsPage;
            case "model" -> modelPage;
            case "advanced" -> advancedPage;
            case "log" -> logPage;
            case "storage" -> storagePage;
            case "keys" -> keysPage;
            default -> gridPage;
        };
        animateIn(shown, dp(4));
        applyTheme();
    }

    private LinearLayout buildGridPage(Context c) {
        // Spec §3: Exact 4-column pill grid, gap 3dp, 999dp radius, padding 2dp 3dp, 9sp text, 13dp glyph
        LinearLayout page = new LinearLayout(c);
        page.setOrientation(VERTICAL);
        page.setPadding(0, dp(2), 0, dp(2));
        String[][] pills = {
                {"board", boardOn ? "Board On" : "Board Off", "board"},
                {"chat", "Chats", "chats"},
                {"newchat", "New chat", "new"},
                {"sliders", "Model settings", "model"},
                {"sliders", "Advanced", "advanced"},
                {"log", "Live log", "log"},
                {"storage", "Storage", "storage"},
        };
        gridPillIcons.clear();
        gridPills.clear();
        for (int rowIdx = 0; rowIdx < 2; rowIdx++) {
            LinearLayout r = row(c);
            for (int col = 0; col < 4; col++) {
                int idx = rowIdx * 4 + col;
                LayoutParams pillLp = new LayoutParams(0,
                        ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                if (col > 0) pillLp.leftMargin = dp(3);
                if (idx >= pills.length) {
                    r.addView(new View(c), pillLp);
                    continue;
                }
                String[] p = pills[idx];
                LinearLayout pill = new LinearLayout(c);
                pill.setOrientation(HORIZONTAL);
                pill.setGravity(Gravity.CENTER);
                pill.setPadding(dp(3), dp(6), dp(3), dp(6));
                pill.setTag("settings-pill:" + p[2]);
                gridPills.add(pill);
                pill.setContentDescription(p[1]);
                pill.setClickable(true);
                pill.setFocusable(true);
                IconView icon = new IconView(c, p[0], PILL_TINTS[idx]);
                gridPillIcons.add(icon);
                pill.addView(icon, new LayoutParams(dp(13), dp(13)));
                TextView label = text(p[1], 9, false);
                label.setGravity(Gravity.CENTER_VERTICAL);
                label.setSingleLine(true);
                label.setEllipsize(TextUtils.TruncateAt.END);
                primaryTexts.add(label);
                if (p[2].equals("board")) boardPillLabel = label;
                LayoutParams labelLp = new LayoutParams(
                        ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                labelLp.leftMargin = dp(3);
                pill.addView(label, labelLp);
                pill.setOnClickListener(v -> {
                    addLog("tap", "Settings pill " + p[1]);
                    switch (p[2]) {
                        case "board" -> setBoardOn(!boardOn);
                        case "new" -> { newChat(); hidePopovers(); }
                        default -> showSettingsPage(p[2]);
                    }
                });
                r.addView(pill, pillLp);
            }
            if (rowIdx > 0) {
                LayoutParams rowLp = new LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
                rowLp.topMargin = dp(3);
                page.addView(r, rowLp);
            } else page.addView(r);
        }
        return page;
    }

    private LinearLayout buildChatsPage(Context c) {
        LinearLayout page = pageLayout(c);
        TextView newBtn = text("+ New chat", 14, true);
        newBtn.setGravity(Gravity.CENTER);
        newBtn.setMinimumHeight(dp(44));
        newBtn.setTag("accentbtn");
        cards.add(newBtn);
        newBtn.setContentDescription("New chat");
        newBtn.setClickable(true);
        newBtn.setFocusable(true);
        newBtn.setOnClickListener(v -> newChat());
        page.addView(newBtn, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        chatsList = new LinearLayout(c);
        chatsList.setOrientation(VERTICAL);
        LayoutParams listLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        listLp.topMargin = dp(8);
        page.addView(chatsList, listLp);
        return page;
    }

    private LinearLayout buildStoragePage(Context c) {
        LinearLayout page = pageLayout(c);
        storageLabel = text("", 12, false);
        mutedTexts.add(storageLabel);
        page.addView(storageLabel);
        TextView note = text("Chats are stored on this device. Export makes a "
                + "JSON copy you can import back; deleted chats stay deleted.", 12, false);
        mutedTexts.add(note);
        LayoutParams noteLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        noteLp.topMargin = dp(8);
        page.addView(note, noteLp);
        LinearLayout btns = row(c);
        btns.addView(chip(c, "Export chats", v -> {
            copyText("Study Lab chats", exportChatsJson());
            addLog("info", "Chats exported to clipboard");
            showStatus("Chats copied — paste anywhere to save");
            toast("Chats copied");
        }));
        btns.addView(chip(c, "Share export", v -> shareText(exportChatsJson())));
        btns.addView(chip(c, "Import chats", v -> importDialog()));
        page.addView(btns);
        return page;
    }

    private LinearLayout buildModelPage(Context c) {
        LinearLayout page = pageLayout(c);
        modelBanner = text(model, 13, true);
        modelBanner.setPadding(dp(10), dp(8), dp(10), dp(8));
        modelBanner.setTag("selected");
        cards.add(modelBanner);
        page.addView(modelBanner, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        LinearLayout grid1 = row(c);
        tempField = gridField(c, grid1, "Temperature (0–2, blank = default)", "e.g. 0.7",
                InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        maxTokensField = gridField(c, grid1, "Max tokens (0 = auto by effort)", "e.g. 4000",
                InputType.TYPE_CLASS_NUMBER);
        page.addView(grid1);
        LinearLayout grid2 = row(c);
        topPField = gridField(c, grid2, "Top P (0–1, blank = default)", "e.g. 0.95",
                InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        LinearLayout noteCell = new LinearLayout(c);
        noteCell.setOrientation(VERTICAL);
        noteCell.setPadding(dp(4), dp(10), dp(4), dp(2));
        TextView note = text("Reasoning effort stays in the composer picker.", 12, false);
        mutedTexts.add(note);
        noteCell.addView(note);
        grid2.addView(noteCell, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        page.addView(grid2);
        TextWatcher modelWatcher = new TextWatcher() {
            public void beforeTextChanged(CharSequence s2, int a, int b, int d) { }
            public void onTextChanged(CharSequence s2, int a, int b, int d) {
                modelDirty = true;
            }
            public void afterTextChanged(Editable e) { }
        };
        tempField.addTextChangedListener(modelWatcher);
        topPField.addTextChangedListener(modelWatcher);
        maxTokensField.addTextChangedListener(modelWatcher);
        streamingCheck = checkRow(c, page, "Streaming", () -> {
            settings.streaming = !settings.streaming;
            saveSettings();
            syncSettingsChecks();
            addLog("info", "Streaming " + (settings.streaming ? "on" : "off"));
        });
        webCheck = checkRow(c, page, "Web search", () -> {
            settings.webSearch = !settings.webSearch;
            globeBtn.setSelected(settings.webSearch);
            saveSettings();
            syncSettingsChecks();
            addLog("info", "Web search " + (settings.webSearch ? "on" : "off"));
            applyTheme();
        });
        page.addView(sectionTitle(c, "Reasoning effort"));
        LinearLayout effortRow = row(c);
        for (int i = 0; i < EFFORTS.length; i++) {
            final String ef = EFFORTS[i];
            TextView b = text(EFFORT_LABELS[i], 11, false);
            b.setGravity(Gravity.CENTER);
            b.setPadding(dp(6), dp(7), dp(6), dp(7));
            b.setTag(ef);
            b.setClickable(true);
            b.setFocusable(true);
            b.setOnClickListener(v -> {
                if (busy) { showStatus("Effort is locked while replying"); return; }
                effort = ef;
                persistPickerState();
                addLog("info", "Effort " + ef);
                applyTheme();
            });
            effortBtns.add(b);
            LayoutParams blp = new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) blp.leftMargin = dp(4);
            effortRow.addView(b, blp);
        }
        page.addView(effortRow);
        settingsError = text("", 13, false);
        settingsError.setTextColor(0xFFC84B4B);
        page.addView(settingsError);
        page.addView(chip(c, "Save model settings", v -> saveModelSettingsFromUi()));
        return page;
    }

    private LinearLayout buildAdvancedPage(Context c) {
        LinearLayout page = pageLayout(c);
        LinearLayout formatRow = row(c);
        formatRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView formatTitle = text("Response format", 13, false);
        mutedTexts.add(formatTitle);
        formatRow.addView(formatTitle, new LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        formatLabel = chip(c, "Text", v -> {
            settings.responseFormat = "text".equals(settings.responseFormat) ? "json_object"
                    : "json_object".equals(settings.responseFormat) ? "json_schema" : "text";
            advancedDirty = true;
            syncAdvancedLabels();
        });
        formatRow.addView(formatLabel);
        page.addView(formatRow);
        schemaNote = text("", 12, false);
        mutedTexts.add(schemaNote);
        page.addView(schemaNote);
        schemaField = settingField(c, page, "JSON schema (json_schema format)",
                "{\"type\":\"object\",...}");
        schemaField.setSingleLine(false);
        schemaField.setMaxLines(3);
        schemaField.setFilters(new InputFilter[]{new InputFilter.LengthFilter(8000)});
        schemaField.addTextChangedListener(dirtyWatcher());

        page.addView(sectionTitle(c, "Example messages (max 8)"));
        examplesList = new LinearLayout(c);
        examplesList.setOrientation(VERTICAL);
        page.addView(examplesList);
        page.addView(chip(c, "Add message/example", v -> {
            if (exampleRows.size() >= 8) { showStatus("Maximum 8 examples"); return; }
            addExampleRow(c, "user", "");
            advancedDirty = true;
            applyTheme();
        }));

        page.addView(sectionTitle(c, "Custom tools (max 8, Board Off only)"));
        TextView toolsNote = text("Custom tools are sent to the model but not "
                + "executed by the board harness.", 12, false);
        mutedTexts.add(toolsNote);
        page.addView(toolsNote);
        toolsList = new LinearLayout(c);
        toolsList.setOrientation(VERTICAL);
        page.addView(toolsList);
        page.addView(chip(c, "Add tool", v -> {
            if (toolRows.size() >= 8) { showStatus("Maximum 8 tools"); return; }
            addToolRow(c, "", "", "");
            advancedDirty = true;
            applyTheme();
        }));
        page.addView(chip(c, "Save advanced settings", v -> saveAdvancedFromUi()));
        return page;
    }

    private LinearLayout buildLogPage(Context c) {
        LinearLayout page = pageLayout(c);
        TextView note = text("Every tap, chat, AI input/output, board write and "
                + "error is logged here (keys redacted, last 800 kept, on this device).",
                12, false);
        mutedTexts.add(note);
        page.addView(note);
        logView = text("", 11, false);
        logView.setTypeface(Typeface.MONOSPACE);
        logView.setTextIsSelectable(true);
        logView.setPadding(dp(8), dp(8), dp(8), dp(8));
        logView.setTag("segment");
        cards.add(logView);
        mutedTexts.add(logView);
        LayoutParams logLp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        logLp.topMargin = dp(8);
        page.addView(logView, logLp);
        logCount = text("", 12, false);
        mutedTexts.add(logCount);
        page.addView(logCount);
        LinearLayout btns = row(c);
        btns.addView(chip(c, "Copy log", v -> {
            copyText("Study Lab live log", getLiveLogText());
            showStatus("Log copied");
            toast("Log copied");
        }));
        btns.addView(chip(c, "Export log", v -> shareText(getLiveLogText())));
        btns.addView(chip(c, "Clear log", v -> {
            liveLog.clear();
            saveLog();
            refreshLogUi();
            showStatus("Log cleared");
        }));
        page.addView(btns);
        return page;
    }

    private LinearLayout buildKeysPage(Context c) {
        LinearLayout page = pageLayout(c);
        String[][] providers = {
                {KEY_META, "Meta"}, {KEY_GEMINI, "Gemini"},
                {KEY_CLAUDE, "Claude"}, {KEY_OPENAI, "OpenAI"},
        };
        for (String[] pr : providers) {
            KeyRow kr = new KeyRow();
            kr.provider = pr[0];
            LinearLayout head = row(c);
            head.setGravity(Gravity.CENTER_VERTICAL);
            TextView name = text(pr[1], 15, true);
            primaryTexts.add(name);
            head.addView(name, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            kr.status = text("", 13, false);
            mutedTexts.add(kr.status);
            head.addView(kr.status);
            LayoutParams hp = new LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            hp.topMargin = dp(12);
            page.addView(head, hp);
            LinearLayout editRow = row(c);
            editRow.setGravity(Gravity.CENTER_VERTICAL);
            kr.field = new EditText(c);
            kr.field.setHint("Paste " + pr[1] + " API key");
            kr.field.setTextSize(14);
            kr.field.setSingleLine(true);
            kr.field.setInputType(InputType.TYPE_CLASS_TEXT
                    | InputType.TYPE_TEXT_VARIATION_PASSWORD);
            kr.field.setBackground(rounded(0, 0, 7));
            kr.field.setTag("field");
            cards.add(kr.field);
            fields.add(kr.field);
            editRow.addView(kr.field, new LayoutParams(0,
                    ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            TextView save = text("Save", 14, true);
            save.setPadding(dp(12), dp(10), dp(12), dp(10));
            save.setContentDescription("Save " + pr[1] + " API key");
            save.setClickable(true);
            save.setFocusable(true);
            primaryTexts.add(save);
            save.setOnClickListener(v -> {
                String value = kr.field.getText().toString().trim();
                if (value.isEmpty()) {
                    showStatus("Paste a " + pr[1] + " key first");
                    return;
                }
                if (value.length() < 8 || value.contains(" ")
                        || value.contains("\n")) {
                    showStatus(pr[1] + " key looks invalid — not saved");
                    return;
                }
                boolean ok = keys != null && keys.put(kr.provider, value)
                        && keys.has(kr.provider);
                if (ok) prefs.edit().putBoolean(
                        "verified_" + kr.provider, true).apply();
                kr.field.setText("");
                refreshKeyStatus(kr);
                refreshPickerSubs();
                addLog(ok ? "info" : "error", ok
                        ? pr[1] + " key saved " + keys.masked(kr.provider)
                        : pr[1] + " key could not be saved");
                showStatus(ok ? pr[1] + " API added + verified" : pr[1] + " key could not be saved");
            });
            editRow.addView(save);
            TextView clear = text("Clear", 14, false);
            clear.setPadding(dp(12), dp(10), dp(12), dp(10));
            clear.setContentDescription("Clear " + pr[1] + " API key");
            clear.setClickable(true);
            clear.setFocusable(true);
            mutedTexts.add(clear);
            clear.setOnClickListener(v -> {
                if (keys != null) keys.put(kr.provider, "");
                prefs.edit().putBoolean("verified_" + kr.provider, false).apply();
                kr.field.setText("");
                refreshKeyStatus(kr);
                refreshPickerSubs();
                addLog("info", pr[1] + " key cleared");
                showStatus(pr[1] + " key cleared");
            });
            editRow.addView(clear);
            page.addView(editRow);
            keyRows.add(kr);
            refreshKeyStatus(kr);
        }
        return page;
    }

    private LinearLayout pageLayout(Context c) {
        LinearLayout page = new LinearLayout(c);
        page.setOrientation(VERTICAL);
        page.setPadding(dp(6), dp(4), dp(6), dp(6));
        return page;
    }

    // ------------------------------------------------------- settings logic

    private TextWatcher dirtyWatcher() {
        return new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int d) { }
            public void onTextChanged(CharSequence s, int a, int b, int d) {
                advancedDirty = true;
            }
            public void afterTextChanged(Editable e) { }
        };
    }

    private TextView checkRow(Context c, LinearLayout parent, String label, Runnable toggle) {
        LinearLayout r = row(c);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setMinimumHeight(dp(44));
        r.setContentDescription(label);
        r.setClickable(true);
        r.setFocusable(true);
        TextView box = text("☐", 18, false);
        primaryTexts.add(box);
        r.addView(box);
        TextView name = text(label, 14, false);
        primaryTexts.add(name);
        LayoutParams nameLp = new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        nameLp.leftMargin = dp(10);
        r.addView(name, nameLp);
        r.setOnClickListener(v -> toggle.run());
        parent.addView(r);
        return box;
    }

    private void syncSettingsChecks() {
        if (streamingCheck != null) streamingCheck.setText(settings.streaming ? "☑" : "☐");
        if (webCheck != null) webCheck.setText(settings.webSearch ? "☑" : "☐");
    }

    /** Refreshes field values only when the model page opens; chip/globe
     *  toggles never call this, so unsaved edits are not wiped. */
    private void refreshSettingsUi() { refreshSettingsUi(false); }

    private void refreshSettingsUi(boolean force) {
        if (tempField == null || (modelDirty && !force)) return;
        tempField.setText(settings.temperature == null ? "" : String.valueOf(settings.temperature));
        topPField.setText(settings.topP == null ? "" : String.valueOf(settings.topP));
        maxTokensField.setText(settings.maxTokens == 0 ? "" : String.valueOf(settings.maxTokens));
        if (modelBanner != null) modelBanner.setText(routeLabel());
        syncSettingsChecks();
        modelDirty = false;
    }

    private void saveModelSettingsFromUi() {
        ProviderRouter.Settings next = settings.copy();
        try {
            String t = tempField.getText().toString().trim();
            next.temperature = t.isEmpty() ? null : Double.parseDouble(t);
            String tp = topPField.getText().toString().trim();
            next.topP = tp.isEmpty() ? null : Double.parseDouble(tp);
            String mt = maxTokensField.getText().toString().trim();
            next.maxTokens = mt.isEmpty() ? 0 : Integer.parseInt(mt);
        } catch (NumberFormatException e) {
            settingsError.setText("Temperature/top P/max tokens must be numbers");
            return;
        }
        String invalid = next.validate();
        if (invalid != null) {
            settingsError.setText(invalid);
            addLog("error", "Model settings not saved: " + invalid);
            return;
        }
        settingsError.setText("");
        settings = next;
        modelDirty = false;
        saveSettings();
        addLog("info", "Model settings saved for " + routeLabel());
        showStatus("Model settings saved");
        toast("Model settings saved");
    }

    private void syncAdvancedLabels() {
        if (formatLabel == null) return;
        if (boardOn) {
            formatLabel.setText("Text (locked — Board On)");
            formatLabel.setEnabled(false);
            formatLabel.setAlpha(0.55f);
        } else {
            formatLabel.setEnabled(true);
            formatLabel.setAlpha(1f);
            formatLabel.setText(switch (settings.responseFormat) {
                case "json_object" -> "JSON object";
                case "json_schema" -> "JSON schema";
                default -> "Text";
            });
        }
        boolean schemaBlocked = boardOn;
        if (schemaField != null) schemaField.setEnabled(!schemaBlocked);
        if (schemaNote != null) schemaNote.setText(schemaBlocked
                ? "Board On locks Response format to Text — switch Board Off to edit."
                : "Schema applies when format is JSON schema.");
    }

    private void refreshAdvancedUi() {
        syncAdvancedLabels();
        if (advancedDirty) return;
        if (schemaField != null) schemaField.setText(settings.jsonSchema);
        Context c = getContext();
        examplesList.removeAllViews();
        exampleRows.clear();
        try {
            org.json.JSONArray arr = settings.examplesJson == null
                    || settings.examplesJson.trim().isEmpty()
                    ? new org.json.JSONArray() : new org.json.JSONArray(settings.examplesJson);
            for (int i = 0; i < Math.min(8, arr.length()); i++) {
                org.json.JSONObject o = arr.optJSONObject(i);
                if (o != null) addExampleRow(c, o.optString("role", "user"),
                        o.optString("content", ""));
            }
        } catch (Exception e) {
            addExampleRow(c, "user", settings.examplesJson);
        }
        toolsList.removeAllViews();
        toolRows.clear();
        try {
            org.json.JSONArray arr = settings.toolsJson == null
                    || settings.toolsJson.trim().isEmpty()
                    ? new org.json.JSONArray() : new org.json.JSONArray(settings.toolsJson);
            for (int i = 0; i < Math.min(8, arr.length()); i++) {
                org.json.JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                org.json.JSONObject fn = o.optJSONObject("function");
                org.json.JSONObject src = fn != null ? fn : o;
                Object params = src.opt("parameters");
                addToolRow(c, src.optString("name", ""), src.optString("description", ""),
                        params == null ? "" : params.toString());
            }
        } catch (Exception ignored) { }
        advancedDirty = false;
        applyTheme();
    }

    private void addExampleRow(Context c, String role, String content) {
        ExampleRow er = new ExampleRow();
        er.role = role == null || role.isEmpty() ? "user" : role;
        LinearLayout wrap = new LinearLayout(c);
        wrap.setOrientation(VERTICAL);
        wrap.setPadding(0, dp(6), 0, dp(6));
        LinearLayout head = row(c);
        head.setGravity(Gravity.CENTER_VERTICAL);
        er.roleBtn = chip(c, er.role, v -> {
            String[] roles = {"user", "assistant", "system", "developer"};
            int idx = 0;
            for (int i = 0; i < roles.length; i++) if (roles[i].equals(er.role)) idx = i;
            er.role = roles[(idx + 1) % roles.length];
            er.roleBtn.setText(er.role);
            advancedDirty = true;
        });
        head.addView(er.roleBtn);
        head.addView(spacer(c));
        TextView remove = text("Remove message", 12, false);
        remove.setPadding(dp(8), dp(8), dp(8), dp(8));
        remove.setClickable(true);
        remove.setFocusable(true);
        mutedTexts.add(remove);
        remove.setOnClickListener(v -> {
            examplesList.removeView(wrap);
            exampleRows.remove(er);
            advancedDirty = true;
        });
        head.addView(remove);
        wrap.addView(head);
        er.text = new EditText(c);
        er.text.setHint("Example content");
        er.text.setText(content);
        er.text.setTextSize(13);
        er.text.setSingleLine(false);
        er.text.setMaxLines(3);
        er.text.setFilters(new InputFilter[]{new InputFilter.LengthFilter(2000)});
        er.text.setTag("field");
        cards.add(er.text);
        fields.add(er.text);
        er.text.addTextChangedListener(dirtyWatcher());
        wrap.addView(er.text);
        examplesList.addView(wrap);
        exampleRows.add(er);
    }

    private void addToolRow(Context c, String name, String desc, String params) {
        ToolRow tr = new ToolRow();
        LinearLayout wrap = new LinearLayout(c);
        wrap.setOrientation(VERTICAL);
        wrap.setPadding(0, dp(6), 0, dp(6));
        tr.name = toolField(c, wrap, "Tool name", name, 64);
        tr.desc = toolField(c, wrap, "Description", desc, 500);
        tr.params = toolField(c, wrap, "Parameters JSON schema", params, 4000);
        tr.params.setSingleLine(false);
        tr.params.setMaxLines(3);
        TextView remove = text("Remove tool", 12, false);
        remove.setPadding(dp(8), dp(8), dp(8), dp(8));
        remove.setClickable(true);
        remove.setFocusable(true);
        mutedTexts.add(remove);
        remove.setOnClickListener(v -> {
            toolsList.removeView(wrap);
            toolRows.remove(tr);
            advancedDirty = true;
        });
        wrap.addView(remove);
        toolsList.addView(wrap);
        toolRows.add(tr);
    }

    private EditText toolField(Context c, LinearLayout parent, String hint,
                               String value, int maxLen) {
        EditText f = new EditText(c);
        f.setHint(hint);
        f.setText(value);
        f.setTextSize(13);
        f.setSingleLine(true);
        f.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLen)});
        f.setTag("field");
        cards.add(f);
        fields.add(f);
        f.addTextChangedListener(dirtyWatcher());
        parent.addView(f, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return f;
    }

    private void saveAdvancedFromUi() {
        ProviderRouter.Settings next = settings.copy();
        next.jsonSchema = schemaField.getText().toString().trim();
        try {
            org.json.JSONArray examples = new org.json.JSONArray();
            for (ExampleRow er : exampleRows) {
                String content = er.text.getText().toString().trim();
                if (content.isEmpty()) continue;
                examples.put(new org.json.JSONObject()
                        .put("role", er.role).put("content", content));
            }
            next.examplesJson = examples.length() == 0 ? "" : examples.toString();
            org.json.JSONArray tools = new org.json.JSONArray();
            for (ToolRow tr : toolRows) {
                String name = tr.name.getText().toString().trim();
                if (name.isEmpty()) continue;
                org.json.JSONObject tool = new org.json.JSONObject().put("name", name);
                String desc = tr.desc.getText().toString().trim();
                if (!desc.isEmpty()) tool.put("description", desc);
                String params = tr.params.getText().toString().trim();
                if (!params.isEmpty()) tool.put("parameters", new org.json.JSONObject(params));
                tools.put(tool);
            }
            next.toolsJson = tools.length() == 0 ? "" : tools.toString();
        } catch (Exception e) {
            showStatus("Advanced settings not saved — check JSON");
            addLog("error", "Advanced settings invalid JSON");
            return;
        }
        String invalid = next.validate();
        if (invalid != null) {
            showStatus(invalid);
            addLog("error", "Advanced settings not saved: " + invalid);
            return;
        }
        settings = next;
        saveSettings();
        advancedDirty = false;
        addLog("info", "Advanced settings saved");
        showStatus("Advanced settings saved");
        toast("Advanced settings saved");
    }

    // ----------------------------------------------------------------- chats

    private void refreshChatsUi() {
        if (chatsList == null) return;
        Context c = getContext();
        chatsList.removeAllViews();
        if (store.chats.isEmpty()) {
            TextView empty = text(talkKaju ? "No Kaju chats yet. Message Kaju and it is saved here." : "No board chats yet. Ask for a topic and it is saved here.",
                    13, false);
            mutedTexts.add(empty);
            empty.setPadding(dp(8), dp(12), dp(8), dp(12));
            chatsList.addView(empty);
        }
        String lastGroup = null;
        for (ProviderRouter.Chat chat : store.sorted()) {
            String group = chatGroup(chat.updated);
            if (!group.equals(lastGroup)) {
                lastGroup = group;
                TextView header = text(group, 11, false);
                header.setLetterSpacing(0.08f);
                header.setPadding(dp(8), dp(14), dp(8), dp(4));
                mutedTexts.add(header);
                chatsList.addView(header);
            }
            LinearLayout r = row(c);
            r.setGravity(Gravity.CENTER_VERTICAL);
            r.setMinimumHeight(dp(56));
            r.setPadding(dp(8), dp(4), dp(4), dp(4));
            boolean active = chat.id.equals(store.activeId);
            if (active) {
                r.setTag("selected");
                cards.add(r);
            }
            r.setContentDescription("Open chat " + chat.title);
            r.setClickable(true);
            r.setFocusable(true);
            r.setSelected(active);
            LinearLayout texts = new LinearLayout(c);
            texts.setOrientation(VERTICAL);
            TextView title = text(chat.title, 14, active);
            title.setSingleLine(true);
            title.setEllipsize(TextUtils.TruncateAt.END);
            primaryTexts.add(title);
            texts.addView(title);
            Route rt = Route.parse(chat.route);
            TextView sub = text(ago(chat.updated) + " · " + chat.messages.size()
                    + " messages" + (talkKaju ? " · Kaju"
                    : " · " + (rt == null ? chat.route : rt.label())
                    + " / " + chat.model), 11, false);
            sub.setSingleLine(true);
            sub.setEllipsize(TextUtils.TruncateAt.END);
            mutedTexts.add(sub);
            texts.addView(sub);
            r.addView(texts, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            View rename = smallIconBtn(c, "pencil", "Rename chat");
            rename.setOnClickListener(v -> renameDialog(chat));
            r.addView(rename, new LayoutParams(dp(40), dp(40)));
            View delete = smallIconBtn(c, "close", "Delete chat");
            delete.setOnClickListener(v -> deleteDialog(chat));
            r.addView(delete, new LayoutParams(dp(40), dp(40)));
            r.setOnClickListener(v -> openChat(chat));
            chatsList.addView(r);
        }
        refreshStorageLabel();
        applyTheme();
    }

    private String chatGroup(long ts) {
        Calendar now = Calendar.getInstance();
        Calendar then = Calendar.getInstance();
        then.setTimeInMillis(ts);
        long days = (startOfDay(now) - startOfDay(then)) / 86400000L;
        if (days <= 0) return "Today";
        if (days == 1) return "Yesterday";
        if (days <= 7) return "Last 7 days";
        return "Older";
    }

    private long startOfDay(Calendar cal) {
        Calendar copy = (Calendar) cal.clone();
        copy.set(Calendar.HOUR_OF_DAY, 0);
        copy.set(Calendar.MINUTE, 0);
        copy.set(Calendar.SECOND, 0);
        copy.set(Calendar.MILLISECOND, 0);
        return copy.getTimeInMillis();
    }

    private String ago(long ts) {
        long mins = Math.max(0, (System.currentTimeMillis() - ts) / 60000L);
        if (mins < 1) return "now";
        if (mins < 60) return mins + "m ago";
        if (mins < 1440) return (mins / 60) + "h ago";
        return (mins / 1440) + "d ago";
    }

    private void openChat(ProviderRouter.Chat chat) {
        if (busy) {
            addLog("info", "Chat switch blocked while replying");
            showStatus("Wait for the reply, or stop it first");
            return;
        }
        store.activeId = chat.id;
        if (!talkKaju) {
            route = chat.route; model = chat.model;
            effort = chat.effort; boardOn = chat.boardOn;
            loadSettingsForModel();
        }
        advancedDirty = false;
        saveChats();
        renderActiveChat();
        refreshChatsUi();
        refreshSettingsUi(true);
        applyTheme();
        addLog("info", "Opened chat: " + chat.title);
        hidePopovers();
        showStatus("Opened chat: " + chat.title);
    }

    private void renameDialog(ProviderRouter.Chat chat) {
        EditText input = new EditText(getContext());
        input.setText(chat.title);
        input.setSelection(chat.title.length());
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(60)});
        input.setSingleLine(true);
        new AlertDialog.Builder(getContext())
                .setTitle("Rename chat")
                .setView(input)
                .setPositiveButton("Save", (d, w) -> {
                    if (store.rename(chat.id, input.getText().toString())) {
                        saveChats();
                        refreshChatsUi();
                        showStatus("Chat renamed");
                    } else showStatus("Name cannot be empty");
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void deleteDialog(ProviderRouter.Chat chat) {
        if (busy && chat.id.equals(pendingChatId)) {
            addLog("info", "Delete blocked while this chat is replying");
            showStatus("This chat is replying — stop it first");
            return;
        }
        new AlertDialog.Builder(getContext())
                .setTitle("Delete this chat?")
                .setMessage("Delete \"" + chat.title + "\" and its history? "
                        + "Only this chat is deleted and it stays deleted.")
                .setPositiveButton("Delete", (d, w) -> {
                    boolean wasActive = chat.id.equals(store.activeId);
                    if (store.delete(chat.id)) {
                        saveChats();
                        if (wasActive) {
                            ProviderRouter.Chat next = store.active();
                            if (next != null) {
                                route = next.route; model = next.model;
                                effort = next.effort; boardOn = next.boardOn;
                                loadSettingsForModel();
                            }
                            renderActiveChat();
                        }
                        refreshChatsUi();
                        applyTheme();
                        addLog("info", "Deleted chat: " + chat.title);
                        showStatus("Chat deleted");
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private void importDialog() {
        EditText input = new EditText(getContext());
        input.setHint("Paste exported chats JSON");
        input.setMinLines(4);
        new AlertDialog.Builder(getContext())
                .setTitle("Import chats")
                .setView(input)
                .setPositiveButton("Import", (d, w) ->
                        importChatsJson(input.getText().toString()))
                .setNegativeButton("Cancel", null)
                .show();
    }

    // ----------------------------------------------------------------- queue

    private void refreshQueueUi() {
        if (queueCard == null) return;
        queueCard.setVisibility(queue.isEmpty() || minimised ? GONE : VISIBLE);
        queueList.removeAllViews();
        Context c = getContext();
        List<String> items = queue.items();
        for (int i = 0; i < items.size(); i++) {
            final int index = i;
            LinearLayout r = row(c);
            r.setGravity(Gravity.CENTER_VERTICAL);
            TextView t = text((queueHeld ? "Held: " : "Queued: ") + items.get(i), 12, false);
            t.setSingleLine(true);
            t.setEllipsize(TextUtils.TruncateAt.END);
            mutedTexts.add(t);
            r.addView(t, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
            if (queueHeld && !busy) {
                TextView sendNow = text("Send", 12, true);
                sendNow.setPadding(dp(8), dp(8), dp(8), dp(8));
                sendNow.setContentDescription("Send held message");
                sendNow.setClickable(true);
                sendNow.setFocusable(true);
                primaryTexts.add(sendNow);
                sendNow.setOnClickListener(v -> {
                    String next = queue.poll();
                    queueHeld = false;
                    refreshQueueUi();
                    if (next != null) dispatch(next);
                });
                r.addView(sendNow);
            }
            TextView edit = text("Edit", 12, false);
            edit.setPadding(dp(8), dp(8), dp(8), dp(8));
            edit.setContentDescription("Edit queued message");
            edit.setClickable(true);
            edit.setFocusable(true);
            mutedTexts.add(edit);
            edit.setOnClickListener(v -> {
                List<String> current = queue.items();
                if (index >= current.size()) return;
                String item = current.get(index);
                String draft = composer.getText().toString().trim();
                queue.cancel(index);
                if (!draft.isEmpty()) queue.enqueue(draft); // keep the draft, swap
                composer.setText(item);
                composer.setSelection(item.length());
                if (queue.isEmpty()) queueHeld = false;
                refreshQueueUi();
                focusComposer();
            });
            r.addView(edit);
            View cancel = smallIconBtn(c, "close", "Discard queued message");
            cancel.setOnClickListener(v -> {
                queue.cancel(index);
                if (queue.isEmpty()) queueHeld = false;
                refreshQueueUi();
                addLog("info", "Queued message discarded");
            });
            r.addView(cancel, new LayoutParams(dp(32), dp(32)));
            queueList.addView(r);
        }
        applyTheme();
    }

    // ---------------------------------------------------- state / persistence

    private void loadState() {
        aiStore = ProviderRouter.ChatStore.fromJson(prefs.getString("chats", ""));
        kajuStore = ProviderRouter.ChatStore.fromJson(prefs.getString("kajuChats", ""));
        store = aiStore;
        liveLog = ProviderRouter.LiveLog.fromJson(prefs.getString("log", ""));
        // Picker state persists even before the first chat exists.
        route = prefs.getString("route", route);
        model = prefs.getString("model", model);
        effort = prefs.getString("effort", effort);
        boardOn = prefs.getBoolean("boardOn", true);
        ProviderRouter.Chat active = store.active();
        if (active != null) {
            route = active.route; model = active.model;
            effort = active.effort; boardOn = active.boardOn;
        }
        boolean known = false;
        for (String[] e : CATEGORIES)
            if (e[1].equals(route) && e[2].equals(model)) known = true;
        if (!known) { route = "META_CLOUDFLARE"; model = "muse-spark-1.3"; }
        if (ProviderRouter.Effort.parse(effort) == null) effort = "low";
        loadSettingsForModel();
    }

    private String settingsKey() { return "settings:" + route + "/" + model; }

    private void loadSettingsForModel() {
        String json = prefs.getString(settingsKey(), null);
        if (json == null) json = prefs.getString("settings", ""); // legacy global
        settings = ProviderRouter.Settings.fromJson(json);
    }

    private void saveChats() {
        prefs.edit().putString("chats", aiStore.toJson())
                .putString("kajuChats", kajuStore.toJson()).apply();
        refreshStorageLabel();
    }

    private void saveSettings() {
        prefs.edit().putString(settingsKey(), settings.toJson())
                .putString("settings", settings.toJson()).apply();
    }

    private void saveLog() {
        prefs.edit().putString("log", liveLog.toJson()).apply();
    }

    private void persistPickerState() {
        prefs.edit().putString("route", route).putString("model", model)
                .putString("effort", effort).putBoolean("boardOn", boardOn).apply();
        ProviderRouter.Chat chat = aiStore.active();
        if (chat != null) {
            chat.route = route; chat.model = model;
            chat.effort = effort; chat.boardOn = boardOn;
            saveChats();
        }
    }

    void addLog(String kind, String text) {
        liveLog.add(System.currentTimeMillis(), kind, text);
        saveLog();
        refreshLogUi();
    }

    private void refreshStorageLabel() {
        if (storageLabel == null) return;
        int msgs = 0;
        for (ProviderRouter.Chat c : store.chats) msgs += c.messages.size();
        storageLabel.setText(store.chats.size() + " chat(s) · " + msgs
                + " message(s) · context ~" + contextPercent() + "% · log "
                + liveLog.size() + "/" + ProviderRouter.LiveLog.CAP);
    }

    private void renderActiveChat() {
        messages.removeAllViews();
        bubbles.clear();
        streamingWrap = null;
        streamingBody = null;
        thinkingWrap = null;
        ProviderRouter.Chat chat = store.active();
        if (chat != null) {
            int from = Math.max(0, chat.messages.size() - 80);
            for (int i = from; i < chat.messages.size(); i++) {
                ProviderRouter.Msg m = chat.messages.get(i);
                renderMessage(m.role().equals("user") ? "You" : "AI", m.text(), false, false);
            }
        }
        syncMessagesVisibility();
        refreshStorageLabel();
        updateContextMeter();
    }

    private void refreshLogUi() {
        if (logView == null) return;
        StringBuilder sb = new StringBuilder();
        int from = Math.max(0, liveLog.entries.size() - 40);
        java.text.SimpleDateFormat fmt =
                new java.text.SimpleDateFormat("HH:mm:ss", Locale.ROOT);
        for (int i = from; i < liveLog.entries.size(); i++) {
            ProviderRouter.LiveLog.Entry e = liveLog.entries.get(i);
            sb.append(fmt.format(new java.util.Date(e.ts())))
                    .append(" [").append(e.kind()).append("] ")
                    .append(e.text()).append('\n');
        }
        logView.setText(sb.toString());
        if (logCount != null)
            logCount.setText(liveLog.size() + " entries saved · local only");
        refreshStorageLabel();
    }

    private void copyText(String label, String text) {
        ClipboardManager cm = (ClipboardManager)
                getContext().getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText(label, text));
    }

    private void shareText(String text) {
        Intent intent = new Intent(Intent.ACTION_SEND);
        intent.setType("text/plain");
        intent.putExtra(Intent.EXTRA_TEXT, text);
        getContext().startActivity(Intent.createChooser(intent, "Share"));
    }

    private void refreshKeyStatus(KeyRow kr) {
        String masked = keys == null ? "" : keys.masked(kr.provider);
        kr.status.setText(masked.isEmpty() ? "No key saved" : "Verified " + masked);
    }

    // ----------------------------------------------------------------- theme

    private void applyTheme() {
        // Exact source-verified --bd-ui-* tokens (Spec §1)
        final int cTop = dark ? 0xFF242E3F : 0xFFF6F8FC;
        final int cBottom = dark ? 0xFF1A2434 : 0xFFE5EAF3;
        final int cBoardOnEdge = dark ? 0xFF6C6993 : 0xFF9F92C7;
        if (dark) {
            cCard = 0xFF242E3F; cCard2 = 0xFF1A2434; cBorder = 0xFF3B4558;
            cFocus = 0xFF6C6993; cText = 0xFFE5EAF3; cMuted = 0xFFACB8CB;
            cPlaceholder = 0xFFACB8CB; cSelected = 0x2BAA8ED7;
            cAccent = 0xFFB8A2F1; cAccentText = 0xFFE5EAF3;
            cSegment = 0xFF1B2331; cShelf = 0xFF1B2331; cMenu = 0xFF202938;
            cHover = 0xFF313C4D; cSendDisabled = 0xFF354057; cSendIconOff = 0xFFA4AFC1;
        } else {
            cCard = 0xFFF6F8FC; cCard2 = 0xFFE5EAF3; cBorder = 0xFFC2CBD9;
            cFocus = 0xFF9F92C7; cText = 0xFF283448; cMuted = 0xFF52647B;
            cPlaceholder = 0xFF52647B; cSelected = 0xFFE7DEFB;
            cAccent = 0xFF7355AD; cAccentText = 0xFF4A337A;
            cSegment = 0xFFE8EDF5; cShelf = 0xFFE8EDF5; cMenu = 0xFFF5F7FC;
            cHover = 0xFFE1E6EF; cSendDisabled = 0xFFD3DCE8; cSendIconOff = 0xFF64758C;
        }
        for (View v : cards) {
            String tag = String.valueOf(v.getTag());
            switch (tag) {
                case "segment" -> v.setBackground(rounded(cSegment, 0, 10));
                case "segment-square" -> v.setBackground(rounded(cSegment, cBorder, 9));
                case "attach" -> v.setBackground(rounded(
                        dark ? 0xFF202938 : 0xFFF5F7FC, cBorder, 999));
                case "composer" -> {
                    GradientDrawable g = new GradientDrawable(
                            GradientDrawable.Orientation.TL_BR,
                            new int[]{cTop, cBottom});
                    g.setCornerRadius(dp(16));
                    int border = (boardOn || (composer != null && composer.hasFocus()))
                            ? cBoardOnEdge : cBorder;
                    g.setStroke(Math.max(1, dp(1)), border);
                    v.setBackground(g);
                }
                case "shelf" -> {
                    // 0dp top / 12dp bottom corners, 1dp border on left/bottom/right ONLY (no top border)
                    GradientDrawable g = new GradientDrawable();
                    g.setColor(cShelf);
                    g.setCornerRadii(new float[]{0, 0, 0, 0,
                            dp(12), dp(12), dp(12), dp(12)});
                    g.setStroke(Math.max(1, dp(1)), cBorder);
                    android.graphics.drawable.LayerDrawable ld =
                            new android.graphics.drawable.LayerDrawable(
                                    new android.graphics.drawable.Drawable[]{g});
                    ld.setLayerInset(0, 0, -dp(4), 0, 0);
                    v.setBackground(ld);
                }
                case "history-card" -> v.setBackground(rounded(cMenu, cBorder, 14));
                case "dark-popover" -> v.setBackground(rounded(cMenu, cBorder, 14));
                case "menu" -> v.setBackground(rounded(cMenu, cBorder, 14));
                case "history" -> v.setBackground(rounded(cMenu, cBorder, 16));
                case "pill" -> v.setBackground(rounded(cMenu, cBorder, 999));
                case "pillbtn" -> v.setBackground(rounded(cHover, cBorder, 10));
                case "hoverbtn" -> v.setBackground(rounded(cHover, 0, 8));
                case "accentbtn" -> v.setBackground(rounded(cAccent, 0, 10));
                case "selected" -> v.setBackground(rounded(cSelected, 0, 10));
                case "avatar" -> v.setBackground(rounded(cSelected, 0, 999));
                case "assistant" -> v.setBackground(rounded(cMenu, cBorder, 12));
                case "dots" -> {
                    v.setBackground(null);
                    if (v instanceof FrameLayout && ((FrameLayout) v).getChildCount() > 0
                            && ((FrameLayout) v).getChildAt(0) instanceof IconView) {
                        ((IconView) ((FrameLayout) v).getChildAt(0))
                                .setColor(toolbarShown ? cAccent : cMuted);
                    }
                }
                case "gear-pill" -> v.setBackground(rounded(cSelected, 0, 11));
                case "field" -> v.setBackground(rounded(cSegment, cBorder, 7));
                case "divider" -> v.setBackgroundColor(cBorder);
                case "r8" -> v.setBackground(rounded(cMenu, cBorder, 8));
                case "r16" -> v.setBackground(rounded(cCard, cBorder, 16));
                default -> v.setBackground(rounded(cCard, cBorder, 16));
            }
        }
        primaryTexts.removeIf(t -> t.getParent() == null);
        mutedTexts.removeIf(t -> t.getParent() == null);
        primaryIcons.removeIf(i -> i.getParent() == null);
        mutedIcons.removeIf(i -> i.getParent() == null);
        fields.removeIf(f -> f.getParent() == null);
        cards.removeIf(v -> v.getParent() == null && v != composerCard);
        for (TextView t : primaryTexts) t.setTextColor(cText);
        for (TextView t : mutedTexts) t.setTextColor(cMuted);
        // Style Spec §3 4-col in-card Settings pills (999dp radius, 0.5dp border, #242E3F->#1B2331)
        for (int i = 0; i < gridPills.size(); i++) {
            View pill = gridPills.get(i);
            String ptag = String.valueOf(pill.getTag());
            boolean active = ptag.equals("settings-pill:board") && boardOn;
            GradientDrawable pg;
            if (active) {
                pg = new GradientDrawable();
                pg.setColor(cSelected);
            } else {
                pg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                        new int[]{cTop, cShelf});
            }
            pg.setCornerRadius(dp(999));
            pg.setStroke(1, active ? cAccent : cBorder);
            pill.setBackground(pg);
            if (pill instanceof LinearLayout && ((LinearLayout) pill).getChildCount() > 1
                    && ((LinearLayout) pill).getChildAt(1) instanceof TextView) {
                ((TextView) ((LinearLayout) pill).getChildAt(1))
                        .setTextColor(active ? cAccent : cText);
            }
        }
        for (int i = 0; i < gridPillIcons.size() && i < PILL_TINTS.length; i++) {
            gridPillIcons.get(i).setColor(PILL_TINTS[i]);
        }
        for (IconView i : primaryIcons) {
            String tag = String.valueOf(i.getTag());
            if (tag.startsWith("effort-check:")) {
                boolean sel = tag.substring(13).equals(effort);
                i.setColor(cAccent);
                i.setVisibility(sel ? VISIBLE : INVISIBLE);
            } else i.setColor(cText);
        }
        for (IconView i : mutedIcons) i.setColor(cMuted);
        // Exact icon colors on Tier 1 + Tier 2
        if (clipBtn instanceof FrameLayout && ((FrameLayout) clipBtn).getChildCount() > 0) {
            View ic = ((FrameLayout) clipBtn).getChildAt(0);
            if (ic instanceof IconView) ((IconView) ic).setColor(cMuted);
        }
        if (micIcon != null) micIcon.setColor(listening ? 0xFFD95464 : cMuted);
        if (gearIconRef != null)
            gearIconRef.setColor(settingsCard != null && settingsCard.getVisibility() == VISIBLE
                    ? cAccent : cMuted);
        if (globeIconRef != null)
            globeIconRef.setColor(settings.webSearch ? cAccent : cMuted);
        if (metaIconRef != null) metaIconRef.setColor(cText);
        for (EditText f : fields) {
            f.setTextColor(cText);
            f.setHintTextColor(cPlaceholder);
        }
        // Dark slate popover rows (Meta model picker + reasoning effort)
        for (Row r : rows) {
            boolean sel = r.route.equals(route) && r.model.equals(model);
            r.view.setBackground(sel ? rounded(cSelected, cAccent, 8) : null);
            r.view.setSelected(sel);
            r.name.setTextColor(sel ? (dark ? 0xFFE9E7FF : cAccentText) : cText);
            if (r.sub != null) r.sub.setTextColor(cMuted);
            r.check.setColor(cAccent);
            r.check.setVisibility(sel ? VISIBLE : INVISIBLE);
        }
        for (TextView b : effortBtns) {
            boolean sel = effort.equals(String.valueOf(b.getTag()));
            b.setBackground(sel ? rounded(cSelected, 0, 8) : rounded(cSegment, cBorder, 8));
            b.setTextColor(sel ? cAccent : cText);
            b.setSelected(sel);
            b.setTypeface(sel ? Typeface.create("sans-serif-medium", Typeface.NORMAL)
                    : Typeface.DEFAULT);
        }
        if (headerTitle != null) {
            headerTitle.setText(boardOn
                    ? "Board On — AI can draw with all board tools."
                    : "Board Off — plain chat only.");
            headerTitle.setTextColor(cMuted);
        }
        if (modelBanner != null) modelBanner.setText(routeLabel());
        if (effortLabel != null)
            for (int i = 0; i < EFFORTS.length; i++)
                if (EFFORTS[i].equals(effort)) effortLabel.setText(EFFORT_LABELS[i]);
        if (boardToggle != null) {
            boardToggle.setText(boardOn ? "Board On" : "Board Off");
        }
        if (dotsBoardLabel != null)
            dotsBoardLabel.setText(boardOn ? "Board On" : "Board Off");
        if (dotsEffortLabel != null)
            for (int i = 0; i < EFFORTS.length; i++)
                if (EFFORTS[i].equals(effort))
                    dotsEffortLabel.setText("Effort: " + EFFORT_LABELS[i]);
        if (dotsContextLabel != null)
            dotsContextLabel.setText("Context " + contextPercent() + "%");
        if (boardPillLabel != null)
            boardPillLabel.setText(boardOn ? "Board On" : "Board Off");
        if (modelName != null) modelName.setVisibility(GONE);
        if (modelChip != null) modelChip.setVisibility(VISIBLE);
        setBackgroundColor(0x00000000);
        if (aiModeBtn != null && kajuModeBtn != null) {
            aiModeBtn.setBackground(talkKaju ? null : rounded(cAccent, 0, 6));
            aiModeBtn.setSelected(!talkKaju);
            if (aiModeIcon != null) aiModeIcon.setColor(talkKaju ? cMuted : (dark ? 0xFF17122A : 0xFFFFFFFF));
            kajuModeBtn.setBackground(talkKaju ? rounded(0x33D65A31, 0, 6) : null);
            kajuModeBtn.setSelected(talkKaju);
            if (kajuModeIcon != null) kajuModeIcon.invalidate();
        }
        if (headerSub != null && !talkKaju)
            headerSub.setText(boardOn ? "Board On · sees this board" : "Board Off · plain chat");
        if (metaIcon != null) {
            metaIcon.name = route.equals("GEMINI") ? "gemini"
                    : route.equals("CLAUDE") ? "claude"
                    : route.equals("OPENAI") ? "openai" : "meta";
            metaIcon.invalidate();
        }
        if (globeBtn != null) {
            globeBtn.setAlpha(settings.webSearch ? 1f : 0.75f);
            globeBtn.setSelected(settings.webSearch);
        }
        if (gearBtn != null)
            gearBtn.setAlpha(settingsCard.getVisibility() == VISIBLE ? 1f : 0.9f);
        if (micBtn != null) {
            micBtn.setBackground(listening
                    ? rounded(dark ? 0x269B7BE1 : cSelected, 0, 999) : null);
            micIcon.setColor(listening ? cAccent : cMuted);
            micBtn.setSelected(listening);
        }
        // Spec §2.4: Radial glossy orb centered at (31%, 22%), #7D879C -> #374359 -> #1B2535
        if (orbDot != null) {
            GradientDrawable dot = new GradientDrawable();
            dot.setShape(GradientDrawable.OVAL);
            dot.setGradientType(GradientDrawable.RADIAL_GRADIENT);
            dot.setGradientCenter(0.31f, 0.22f);
            dot.setGradientRadius(dp(9));
            dot.setColors(new int[]{0xFF7D879C, 0xFF374359, 0xFF1B2535});
            dot.setStroke(1, historyExpanded ? cAccent : 0xFF9590B5);
            orbDot.setBackground(dot);
            orbDot.setElevation(dp(2));
            orbBtn.setSelected(historyExpanded);
        }
        if (orbBtn != null) orbBtn.setBackground(null);
        if (trace != null) trace.color = cAccent;
        for (View[] b : bubbles) {
            boolean user = b[2] != null;
            boolean error = b[3] != null;
            GradientDrawable g = new GradientDrawable();
            g.setColor(user ? cSelected : cMenu);
            if (user) g.setCornerRadii(new float[]{
                    dp(12), dp(12), dp(12), dp(12), dp(4), dp(4), dp(12), dp(12)});
            else g.setCornerRadius(dp(12));
            if (error) g.setStroke(Math.max(1, dp(1)), 0xFFD95464);
            b[0].setBackground(g);
            ((TextView) b[1]).setTextColor(cText);
        }
        syncAdvancedLabels();
        updateContextMeter();
        if (sendIcon != null) updateSendState();
    }

    static int blend(int a, int b, float t) {
        return Color.rgb(
                Math.round(Color.red(a) * t + Color.red(b) * (1 - t)),
                Math.round(Color.green(a) * t + Color.green(b) * (1 - t)),
                Math.round(Color.blue(a) * t + Color.blue(b) * (1 - t)));
    }

    // ------------------------------------------------------------ view utils

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable rounded(int fill, int stroke, int radiusDp) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(fill);
        d.setCornerRadius(dp(radiusDp));
        if (stroke != 0) d.setStroke(Math.max(1, dp(1)), stroke);
        return d;
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(getContext());
        t.setText(s);
        t.setTextSize(sp);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private LinearLayout row(Context c) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(HORIZONTAL);
        return l;
    }

    static final class CappedScrollView extends ScrollView {
        private final int maxHeightPx;
        CappedScrollView(Context c, int maxHeightPx) {
            super(c);
            this.maxHeightPx = maxHeightPx;
        }
        @Override protected void onMeasure(int wSpec, int hSpec) {
            int cap = maxHeightPx;
            View p = getParent() instanceof View ? (View) getParent() : null;
            View root = p != null && p.getParent() instanceof View ? (View) p.getParent() : null;
            if (root != null && root.getHeight() > 0) {
                int visibleH = root.getHeight() - root.getPaddingTop() - root.getPaddingBottom();
                int reservePx = Math.round(230 * getResources().getDisplayMetrics().density);
                int dynCap = Math.max(Math.round(96 * getResources().getDisplayMetrics().density),
                        visibleH - reservePx);
                cap = Math.min(cap, dynCap);
            }
            super.onMeasure(wSpec, MeasureSpec.makeMeasureSpec(cap, MeasureSpec.AT_MOST));
        }
    }

    /** Thinking trace: droplet segments orbiting the composer border. */
    static final class TraceView extends View {
        int color = 0xFFBCA6FA;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path path = new Path();
        private final PathMeasure measure = new PathMeasure();
        private final float[] pos = new float[2];
        private ValueAnimator animator;
        private float phase;

        TraceView(Context c) {
            super(c);
            setClickable(false);
            setFocusable(false);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        void start() {
            if (animator != null && animator.isRunning()) return;
            animator = ValueAnimator.ofFloat(0f, 1f);
            animator.setDuration(4400);
            animator.setRepeatCount(ValueAnimator.INFINITE);
            animator.setInterpolator(new PathInterpolator(0.45f, 0.13f, 0.55f, 0.87f));
            animator.addUpdateListener(a -> {
                phase = (Float) a.getAnimatedValue();
                invalidate();
            });
            animator.start();
        }

        void stop() {
            if (animator != null) animator.cancel();
        }

        @Override protected void onDraw(Canvas canvas) {
            float inset = getResources().getDisplayMetrics().density;
            RectF rect = new RectF(inset, inset, getWidth() - inset, getHeight() - inset);
            path.reset();
            float r = 15 * getResources().getDisplayMetrics().density;
            path.addRoundRect(rect, r, r, Path.Direction.CW);
            measure.setPath(path, false);
            float length = measure.getLength();
            if (length <= 0) return;
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeCap(Paint.Cap.ROUND);
            for (int i = 15; i >= 0; i--) {
                float t = phase - i * 0.0113f;
                t = t - (float) Math.floor(t);
                float d = t * length;
                measure.getPosTan(d, pos, null);
                float frac = 1f - i / 16f;
                paint.setColor(color);
                paint.setAlpha(Math.round(255 * (0.12f + 0.68f * frac)));
                paint.setStrokeWidth(getResources().getDisplayMetrics().density
                        * (0.7f + 1.6f * frac));
                canvas.drawPoint(pos[0], pos[1], paint);
            }
        }
    }

    /** Context ring around the send button. */
    static final class RingView extends View {
        float fraction;
        int color = 0xFFBCA6FA, track = 0xFF38455E;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        RingView(Context c) {
            super(c);
            setClickable(false);
            setFocusable(false);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onDraw(Canvas canvas) {
            float inset = getResources().getDisplayMetrics().density;
            RectF rect = new RectF(inset, inset, getWidth() - inset, getHeight() - inset);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(inset);
            paint.setColor(track);
            canvas.drawArc(rect, 0, 360, false, paint);
            if (fraction > 0) {
                paint.setColor(color);
                paint.setStrokeCap(Paint.Cap.ROUND);
                canvas.drawArc(rect, -90, 360 * Math.min(1f, fraction), false, paint);
            }
        }
    }

    /** Extra-shelf context meter bar (24x4 pill). */
    static final class ContextBar extends View {
        float fraction;
        int color = 0xFFBCA6FA, track = 0xFF38455E;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        ContextBar(Context c) {
            super(c);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        }

        @Override protected void onDraw(Canvas canvas) {
            float r = getHeight() / 2f;
            paint.setColor(track);
            canvas.drawRoundRect(0, 0, getWidth(), getHeight(), r, r, paint);
            if (fraction > 0) {
                paint.setColor(color);
                canvas.drawRoundRect(0, 0, getWidth() * Math.min(1f, fraction),
                        getHeight(), r, r, paint);
            }
        }
    }

    private LinearLayout card(Context c, int radiusDp) {
        LinearLayout l = new LinearLayout(c);
        l.setOrientation(VERTICAL);
        l.setClickable(true); // card surface consumes touches; children still click
        l.setPadding(dp(12), dp(10), dp(12), dp(10));
        l.setTag("r" + radiusDp);
        cards.add(l);
        return l;
    }

    private LinearLayout menuCard(Context c) {
        LinearLayout l = card(c, 10);
        l.setTag("menu");
        l.setPadding(dp(5), dp(5), dp(5), dp(5));
        l.setElevation(dp(8));
        return l;
    }

    private LayoutParams cardParams() {
        LayoutParams lp = new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(10);
        return lp;
    }

    private LayoutParams popParams(int gravity, int margin, int widthDp) {
        LayoutParams lp = new LayoutParams(dp(widthDp),
                ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.gravity = gravity;
        if (gravity == Gravity.START) lp.leftMargin = margin;
        else lp.rightMargin = margin;
        lp.topMargin = dp(4);
        lp.bottomMargin = dp(6);
        return lp;
    }

    private View spacer(Context c) {
        View v = new View(c);
        v.setLayoutParams(new LayoutParams(0, 1, 1f));
        return v;
    }

    private FrameLayout circleBtn(Context c, String icon, String desc,
                                  int sizeDp, int iconDp, boolean circled) {
        FrameLayout btn = new FrameLayout(c);
        btn.setContentDescription(desc);
        btn.setClickable(true);
        btn.setFocusable(true);
        if (circled) {
            btn.setTag("attach");
            cards.add(btn);
        }
        IconView iv = new IconView(c, icon, 0);
        mutedIcons.add(iv);
        btn.addView(iv, new FrameLayout.LayoutParams(dp(iconDp), dp(iconDp), Gravity.CENTER));
        return btn;
    }

    private FrameLayout shelfIconBtn(Context c, String icon, String desc) {
        FrameLayout btn = new FrameLayout(c);
        btn.setLayoutParams(new LayoutParams(dp(40), dp(40)));
        btn.setContentDescription(desc);
        btn.setClickable(true);
        btn.setFocusable(true);
        IconView iv = new IconView(c, icon, 0);
        mutedIcons.add(iv);
        btn.addView(iv, new FrameLayout.LayoutParams(dp(18), dp(18), Gravity.CENTER));
        return btn;
    }

    private FrameLayout smallIconBtnFrame(Context c, String icon, String desc) {
        FrameLayout btn = new FrameLayout(c);
        btn.setLayoutParams(new LayoutParams(dp(40), dp(40)));
        btn.setContentDescription(desc);
        btn.setClickable(true);
        btn.setFocusable(true);
        IconView iv = new IconView(c, icon, 0);
        mutedIcons.add(iv);
        btn.addView(iv, new FrameLayout.LayoutParams(dp(17), dp(17), Gravity.CENTER));
        return btn;
    }

    private View smallIconBtn(Context c, String icon, String desc) {
        return smallIconBtnFrame(c, icon, desc);
    }

    private LinearLayout chipRow(Context c, String icon, String desc) {
        LinearLayout chip = row(c);
        chip.setGravity(Gravity.CENTER_VERTICAL);
        chip.setPadding(dp(10), dp(4), dp(10), dp(4));
        chip.setMinimumHeight(dp(40));
        chip.setTag("segment");
        cards.add(chip);
        chip.setContentDescription(desc);
        chip.setClickable(true);
        chip.setFocusable(true);
        IconView iv = new IconView(c, icon, 0);
        mutedIcons.add(iv);
        LayoutParams ivLp = new LayoutParams(dp(15), dp(15));
        ivLp.rightMargin = dp(5);
        chip.addView(iv, ivLp);
        return chip;
    }

    private LinearLayout menuRow(Context c, String icon, String label, OnClickListener click) {
        LinearLayout r = row(c);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(dp(10), dp(8), dp(10), dp(8));
        r.setMinimumHeight(dp(44));
        r.setContentDescription(label);
        r.setClickable(true);
        r.setFocusable(true);
        IconView iv = new IconView(c, icon, 0);
        mutedIcons.add(iv);
        LayoutParams ivLp = new LayoutParams(dp(16), dp(16));
        ivLp.rightMargin = dp(10);
        r.addView(iv, ivLp);
        TextView t = text(label, 13, false);
        primaryTexts.add(t);
        r.addView(t);
        r.setOnClickListener(click);
        return r;
    }

    private TextView sectionTitle(Context c, String title) {
        TextView t = text(title, 14, true);
        t.setPadding(0, dp(16), 0, dp(6));
        primaryTexts.add(t);
        return t;
    }

    private TextView chip(Context c, String label, OnClickListener click) {
        TextView t = text(label, 13, false);
        t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        t.setPadding(dp(12), dp(8), dp(12), dp(8));
        t.setMinimumHeight(dp(44));
        t.setGravity(Gravity.CENTER);
        t.setContentDescription(label);
        t.setClickable(true);
        t.setFocusable(true);
        t.setTag("segment");
        cards.add(t);
        primaryTexts.add(t);
        t.setOnClickListener(click);
        LayoutParams lp = new LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(8);
        lp.topMargin = dp(6);
        lp.bottomMargin = dp(6);
        t.setLayoutParams(lp);
        return t;
    }

    private EditText settingField(Context c, LinearLayout parent, String label, String hint) {
        TextView l = text(label, 13, false);
        l.setPadding(0, dp(10), 0, dp(2));
        mutedTexts.add(l);
        parent.addView(l);
        EditText f = new EditText(c);
        f.setHint(hint);
        f.setTextSize(14);
        f.setSingleLine(true);
        f.setTag("field");
        cards.add(f);
        fields.add(f);
        parent.addView(f, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        return f;
    }

    private EditText gridField(Context c, LinearLayout parent, String label,
                               String hint, int inputType) {
        LinearLayout cell = new LinearLayout(c);
        cell.setOrientation(VERTICAL);
        cell.setPadding(dp(4), 0, dp(4), 0);
        TextView l = text(label, 12, false);
        l.setPadding(0, dp(10), 0, dp(2));
        mutedTexts.add(l);
        cell.addView(l);
        EditText f = new EditText(c);
        f.setHint(hint);
        f.setTextSize(14);
        f.setSingleLine(true);
        f.setInputType(inputType);
        f.setTag("field");
        cards.add(f);
        fields.add(f);
        cell.addView(f, new LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        parent.addView(cell, new LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return f;
    }
}
