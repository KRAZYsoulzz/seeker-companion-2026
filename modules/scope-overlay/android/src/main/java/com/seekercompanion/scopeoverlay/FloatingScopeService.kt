package com.seekercompanion.scopeoverlay

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.text.Editable
import android.text.TextUtils
import android.text.TextWatcher
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import java.util.concurrent.CopyOnWriteArrayList

class FloatingScopeService : Service(), SpeechManager.Listener {

    private lateinit var windowManager: WindowManager
    private lateinit var repository: ScopeRepository
    private lateinit var speechManager: SpeechManager

    private var collapsedRoot: LinearLayout? = null
    private var expandedRoot: LinearLayout? = null

    private lateinit var collapsedParams: WindowManager.LayoutParams
    private lateinit var expandedParams: WindowManager.LayoutParams

    private val collapsedMicViews = mutableMapOf<ElevationType, FrameLayout>()
    private val collapsedMicLabels = mutableMapOf<ElevationType, TextView>()
    private val collapsedBadges = mutableMapOf<ElevationType, TextView>()
    private var collapsedFeedbackView: TextView? = null

    private val expandedPills = mutableMapOf<ElevationType, TextView>()
    private val expandedContainers = mutableMapOf<ElevationType, LinearLayout>()
    private val expandedMicViews = mutableMapOf<ElevationType, TextView>()
    private var expandedTotalLabel: TextView? = null
    private var expandedFeedbackView: TextView? = null
    private var expandedSaveBtn: TextView? = null

    private var isExpanded = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private var hideFeedbackRunnable: Runnable? = null

    @Volatile
    private var isExportingDiagram = false

    private val repositoryListener: () -> Unit = {
        mainHandler.post { updateAllViews() }
    }

    // ── Seeker Companion Obsidian + Brushed Gold Palette ──
    private val cBg = Color.parseColor("#13151A")
    private val cCardTop = Color.parseColor("#2A2E35")
    private val cCardBot = Color.parseColor("#1D2027")
    private val cInset = Color.parseColor("#161920")
    private val cRowBg = Color.parseColor("#1B1F27")
    private val cBorder = Color.parseColor("#3A404D")
    private val cBorderSubtle = Color.parseColor("#262B35")
    private val cGold = Color.parseColor("#E2C275")
    private val cGoldTop = Color.parseColor("#E5C87E")
    private val cGoldBot = Color.parseColor("#C4A836")
    private val cGoldInk = Color.parseColor("#2A240A")
    private val cWhite = Color.parseColor("#F1F5F9")
    private val cMuted = Color.parseColor("#8E9BAE")
    private val cDim = Color.parseColor("#555D6A")
    private val cDanger = Color.parseColor("#F87171")
    private val cDangerBg = Color.parseColor("#2D1518")
    private val cDangerBorder = Color.parseColor("#572228")

    private data class ElevColors(val accent: Int, val bg: Int, val border: Int)

    private fun colorsFor(type: ElevationType): ElevColors = when (type) {
        ElevationType.FRONT -> ElevColors(Color.parseColor("#E2C275"), Color.parseColor("#2B2312"), Color.parseColor("#5C4A1E"))
        ElevationType.RIGHT -> ElevColors(Color.parseColor("#60A5FA"), Color.parseColor("#162538"), Color.parseColor("#28466B"))
        ElevationType.BACK -> ElevColors(Color.parseColor("#4ADE80"), Color.parseColor("#132E20"), Color.parseColor("#21543A"))
        ElevationType.LEFT -> ElevColors(Color.parseColor("#C084FC"), Color.parseColor("#261838"), Color.parseColor("#4A2C70"))
    }

    private fun dp(v: Int): Int =
        TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun gradientBg(
        topColor: Int,
        botColor: Int,
        radiusDp: Int,
        strokeColor: Int? = null,
        strokeDp: Int = 1
    ): GradientDrawable {
        return GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, intArrayOf(topColor, botColor)).apply {
            cornerRadius = dp(radiusDp).toFloat()
            if (strokeColor != null) setStroke(dp(strokeDp), strokeColor)
        }
    }

    private fun solidBg(
        fillColor: Int,
        radiusDp: Int,
        strokeColor: Int? = null,
        strokeDp: Int = 1
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(fillColor)
            cornerRadius = dp(radiusDp).toFloat()
            if (strokeColor != null) setStroke(dp(strokeDp), strokeColor)
        }
    }

    private fun overlayWindowType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        notifyStateChanged(true)
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        repository = ScopeRepository.getInstance(this)
        speechManager = SpeechManager(this)
        speechManager.setListener(this)

        createNotificationChannel()
        startForegroundWithNotification()

        buildCollapsedView()
        buildExpandedView()

        repository.addListener(repositoryListener)
        showCollapsedView()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Scope Floating HUD",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Active floating exterior scope sheet overlay"
            }
            nm.createNotificationChannel(ch)
        }
    }

    private fun startForegroundWithNotification() {
        val launchIntent = packageManager.getLaunchIntentForPackage(packageName)?.apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = if (launchIntent != null) {
            PendingIntent.getActivity(this, 0, launchIntent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        } else null

        val notification: Notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Seeker Scope HUD")
            .setContentText("Hold F / R / B / L on the floating bar to dictate damages")
            .setSmallIcon(R.drawable.ic_scope_mic)
            .apply { if (pi != null) setContentIntent(pi) }
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // COLLAPSED COMPACT FLOATING BAR (OBSIDIAN + BRUSHED GOLD)
    // ─────────────────────────────────────────────────────────────────────────

    @SuppressLint("ClickableViewAccessibility")
    private fun buildCollapsedView() {
        collapsedMicViews.clear()
        collapsedMicLabels.clear()
        collapsedBadges.clear()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
        }

        // Floating live feedback pill above bar
        val feedback = TextView(this).apply {
            visibility = View.GONE
            setTextColor(cGold)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
            background = solidBg(cBg, 14, cGold, 1)
            setPadding(dp(12), dp(6), dp(12), dp(6))
            elevation = dp(6).toFloat()
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(6)
            }
        }
        collapsedFeedbackView = feedback
        root.addView(feedback)

        // Main compact pill bar
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = gradientBg(cCardTop, cBg, 24, cBorder, 1)
            setPadding(dp(8), dp(7), dp(8), dp(7))
            elevation = dp(8).toFloat()
        }

        // Drag handle
        val dragHandle = TextView(this).apply {
            text = "⋮⋮"
            setTextColor(cMuted)
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(6), dp(8), dp(6), dp(8))
        }
        bar.addView(dragHandle)

        // 4 Hold-to-Talk Elevation buttons: F, R, B, L
        for (type in ElevationType.entries) {
            val ec = colorsFor(type)
            val holder = FrameLayout(this).apply {
                background = solidBg(ec.bg, 14, ec.border, 1)
                layoutParams = LinearLayout.LayoutParams(dp(42), dp(42)).apply {
                    marginStart = dp(4)
                    marginEnd = dp(4)
                }
            }
            val lbl = TextView(this).apply {
                text = type.shortCode
                setTextColor(ec.accent)
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
            val badge = TextView(this).apply {
                visibility = View.GONE
                setTextColor(cGoldInk)
                textSize = 9.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                background = solidBg(cGold, 8)
                minWidth = dp(16)
                setPadding(dp(4), dp(1), dp(4), dp(1))
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.TOP or Gravity.END
                ).apply {
                    topMargin = dp(2)
                    marginEnd = dp(2)
                }
            }
            holder.addView(lbl)
            holder.addView(badge)
            setupPushToTalk(holder, type)

            collapsedMicViews[type] = holder
            collapsedMicLabels[type] = lbl
            collapsedBadges[type] = badge
            bar.addView(holder)
        }

        // Expand button
        val expandBtn = TextView(this).apply {
            text = "⊞"
            setTextColor(cGold)
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cInset, 14, cBorder, 1)
            layoutParams = LinearLayout.LayoutParams(dp(38), dp(38)).apply {
                marginStart = dp(4)
            }
            setOnClickListener { toggleExpanded(true) }
        }
        bar.addView(expandBtn)

        root.addView(bar)
        collapsedRoot = root

        collapsedParams = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(16)
            y = dp(90)
        }

        setupDragListener(dragHandle, collapsedParams, root)
        updateCollapsedCounts()
    }

    // ─────────────────────────────────────────────────────────────────────────
    // EXPANDED 4-QUADRANT REVIEW PANEL (OBSIDIAN + BRUSHED GOLD)
    // ─────────────────────────────────────────────────────────────────────────

    @SuppressLint("ClickableViewAccessibility")
    private fun buildExpandedView() {
        expandedPills.clear()
        expandedContainers.clear()
        expandedMicViews.clear()

        val screenW = resources.displayMetrics.widthPixels
        val screenH = resources.displayMetrics.heightPixels
        val panelW = (screenW * 0.94f).toInt().coerceAtMost(dp(420))
        val gridMaxH = (screenH * 0.56f).toInt()

        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = solidBg(cBg, 22, cBorder, 1)
            elevation = dp(12).toFloat()
            clipToPadding = false
        }

        // Draggable Header
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = gradientBg(cCardTop, cCardBot, 20, cBorderSubtle, 1)
            setPadding(dp(12), dp(10), dp(10), dp(10))
        }

        val dragTitleArea = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val titleTxt = TextView(this).apply {
            text = "⋮⋮  Scope Sheet"
            setTextColor(cWhite)
            textSize = 15.5f
            typeface = Typeface.DEFAULT_BOLD
        }
        val totalBadge = TextView(this).apply {
            text = "0 items"
            setTextColor(cGold)
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            background = solidBg(Color.parseColor("#2B2312"), 10, Color.parseColor("#5C4A1E"), 1)
            setPadding(dp(8), dp(3), dp(8), dp(3))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply { marginStart = dp(8) }
        }
        expandedTotalLabel = totalBadge
        dragTitleArea.addView(titleTxt)
        dragTitleArea.addView(totalBadge)
        header.addView(dragTitleArea)

        val minBtn = makeHeaderIconBtn("—", cGold, cInset, cBorder) { toggleExpanded(false) }
        val closeBtn = makeHeaderIconBtn("✕", cDanger, cDangerBg, cDangerBorder) { stopSelf() }.apply {
            (layoutParams as LinearLayout.LayoutParams).marginStart = dp(6)
        }
        header.addView(minBtn)
        header.addView(closeBtn)
        panel.addView(header)

        // Expanded live feedback strip
        val expFeedback = TextView(this).apply {
            visibility = View.GONE
            setTextColor(cGold)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cRowBg, 10, cGold, 1)
            setPadding(dp(10), dp(6), dp(10), dp(6))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(10), dp(8), dp(10), 0)
            }
        }
        expandedFeedbackView = expFeedback
        panel.addView(expFeedback)

        // Scrollable 2x2 Quadrant Grid
        val gridScroll = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(8), dp(8), dp(8), dp(8))
            }
        }
        val gridHolder = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        topRow.addView(buildQuadrantCard(ElevationType.FRONT, isLeftCol = true))
        topRow.addView(buildQuadrantCard(ElevationType.RIGHT, isLeftCol = false))

        val botRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(8)
            }
        }
        botRow.addView(buildQuadrantCard(ElevationType.BACK, isLeftCol = true))
        botRow.addView(buildQuadrantCard(ElevationType.LEFT, isLeftCol = false))

        gridHolder.addView(topRow)
        gridHolder.addView(botRow)
        gridScroll.addView(gridHolder)
        panel.addView(gridScroll)

        // Constrain ScrollView max height smoothly
        gridScroll.addOnLayoutChangeListener { v, _, _, _, _, _, _, _, _ ->
            if (v.height > gridMaxH) {
                v.layoutParams = (v.layoutParams as LinearLayout.LayoutParams).apply { height = gridMaxH }
            }
        }

        // Bottom Actions Row
        val actionsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10), dp(4), dp(10), dp(10))
        }

        val saveBtn = TextView(this).apply {
            text = "Save PNG"
            setTextColor(cGoldInk)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = gradientBg(cGoldTop, cGoldBot, 14)
            setPadding(dp(8), dp(10), dp(8), dp(10))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.15f)
            setOnClickListener { exportDiagramImage() }
        }
        expandedSaveBtn = saveBtn

        val shareBtn = TextView(this).apply {
            text = "Share"
            setTextColor(cGold)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = gradientBg(cCardTop, cCardBot, 14, cBorder, 1)
            setPadding(dp(8), dp(10), dp(8), dp(10))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.9f).apply { marginStart = dp(6) }
            setOnClickListener { shareDiagramImage() }
        }

        val copyAllBtn = TextView(this).apply {
            text = "Copy All"
            setTextColor(cWhite)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = gradientBg(cCardTop, cCardBot, 14, cBorder, 1)
            setPadding(dp(8), dp(10), dp(8), dp(10))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.0f).apply { marginStart = dp(6) }
            setOnClickListener { copyAllText() }
        }

        val clearBtn = TextView(this).apply {
            text = "Clear"
            setTextColor(cDanger)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cDangerBg, 14, cDangerBorder, 1)
            setPadding(dp(8), dp(10), dp(8), dp(10))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.78f).apply { marginStart = dp(6) }
            setOnClickListener { showClearConfirmDialog() }
        }

        actionsRow.addView(saveBtn)
        actionsRow.addView(shareBtn)
        actionsRow.addView(copyAllBtn)
        actionsRow.addView(clearBtn)
        panel.addView(actionsRow)

        expandedRoot = panel

        expandedParams = WindowManager.LayoutParams(
            panelW,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayWindowType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
        }

        setupDragListener(dragTitleArea, expandedParams, panel)
        updateExpandedLists()
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun buildQuadrantCard(type: ElevationType, isLeftCol: Boolean): LinearLayout {
        val ec = colorsFor(type)
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = solidBg(cInset, 14, cBorderSubtle, 1)
            setPadding(dp(8), dp(8), dp(8), dp(8))
            minimumHeight = dp(130)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                if (isLeftCol) marginEnd = dp(4) else marginStart = dp(4)
            }
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(6)
            }
        }

        val pill = TextView(this).apply {
            text = type.title
            setTextColor(ec.accent)
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            background = solidBg(ec.bg, 8, ec.border, 1)
            setPadding(dp(7), dp(3), dp(7), dp(3))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        expandedPills[type] = pill
        topBar.addView(pill)

        val micBtn = TextView(this).apply {
            text = "🎤"
            textSize = 11f
            gravity = Gravity.CENTER
            background = solidBg(cCardBot, 8, cBorder, 1)
            layoutParams = LinearLayout.LayoutParams(dp(26), dp(26)).apply { marginStart = dp(4) }
        }
        setupPushToTalk(micBtn, type)
        expandedMicViews[type] = micBtn
        topBar.addView(micBtn)

        val addBtn = TextView(this).apply {
            text = "+"
            setTextColor(ec.accent)
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(ec.bg, 8, ec.border, 1)
            layoutParams = LinearLayout.LayoutParams(dp(26), dp(26)).apply { marginStart = dp(4) }
            setOnClickListener { showDamageItemDialog(type, null) }
        }
        topBar.addView(addBtn)

        val copyBtn = TextView(this).apply {
            text = "⧉"
            setTextColor(cMuted)
            textSize = 12f
            gravity = Gravity.CENTER
            background = solidBg(cCardBot, 8, cBorderSubtle, 1)
            layoutParams = LinearLayout.LayoutParams(dp(24), dp(26)).apply { marginStart = dp(3) }
            setOnClickListener { copyElevationText(type) }
        }
        topBar.addView(copyBtn)

        card.addView(topBar)

        val itemsCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
        }
        expandedContainers[type] = itemsCol
        card.addView(itemsCol)

        return card
    }

    private fun makeHeaderIconBtn(label: String, textColor: Int, bg: Int, border: Int, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            setTextColor(textColor)
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(bg, 10, border, 1)
            layoutParams = LinearLayout.LayoutParams(dp(32), dp(32))
            setOnClickListener { onClick() }
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PUSH-TO-TALK & DRAGGING
    // ─────────────────────────────────────────────────────────────────────────

    @SuppressLint("ClickableViewAccessibility")
    private fun setupPushToTalk(view: View, elevation: ElevationType) {
        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    cancelPendingHideFeedback()
                    view.isPressed = true
                    setElevationButtonActive(elevation, true)
                    showLiveFeedback("Listening for ${elevation.title}…", autoHideDelayMs = 0)
                    speechManager.startListening(elevation)
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL, MotionEvent.ACTION_OUTSIDE -> {
                    view.isPressed = false
                    setElevationButtonActive(elevation, false)
                    speechManager.stopListening()
                    true
                }
                else -> false
            }
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun setupDragListener(touchTarget: View, params: WindowManager.LayoutParams, rootView: View) {
        var initialX = 0
        var initialY = 0
        var initialTouchX = 0f
        var initialTouchY = 0f

        touchTarget.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - initialTouchX).toInt()
                    params.y = initialY + (event.rawY - initialTouchY).toInt()
                    if (rootView.isAttachedToWindow) {
                        windowManager.updateViewLayout(rootView, params)
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun setElevationButtonActive(elevation: ElevationType, active: Boolean) {
        val ec = colorsFor(elevation)
        collapsedMicViews[elevation]?.let { btn ->
            btn.background = if (active) gradientBg(cGoldTop, cGoldBot, 14) else solidBg(ec.bg, 14, ec.border, 1)
            btn.animate().scaleX(if (active) 1.1f else 1f).scaleY(if (active) 1.1f else 1f).setDuration(110).start()
        }
        collapsedMicLabels[elevation]?.setTextColor(if (active) cGoldInk else ec.accent)

        expandedMicViews[elevation]?.let { btn ->
            btn.background = if (active) gradientBg(cGoldTop, cGoldBot, 8) else solidBg(cCardBot, 8, cBorder, 1)
            btn.animate().scaleX(if (active) 1.12f else 1f).scaleY(if (active) 1.12f else 1f).setDuration(110).start()
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // VIEW SWITCHING & UPDATES
    // ─────────────────────────────────────────────────────────────────────────

    private fun showCollapsedView() {
        val v = collapsedRoot ?: return
        if (!v.isAttachedToWindow) {
            windowManager.addView(v, collapsedParams)
        }
    }

    private fun toggleExpanded(expand: Boolean) {
        isExpanded = expand
        val cView = collapsedRoot
        val eView = expandedRoot
        if (expand) {
            if (cView?.isAttachedToWindow == true) windowManager.removeView(cView)
            if (eView != null && !eView.isAttachedToWindow) windowManager.addView(eView, expandedParams)
            updateExpandedLists()
        } else {
            if (eView?.isAttachedToWindow == true) windowManager.removeView(eView)
            if (cView != null && !cView.isAttachedToWindow) windowManager.addView(cView, collapsedParams)
            updateCollapsedCounts()
        }
    }

    private fun updateAllViews() {
        updateCollapsedCounts()
        if (isExpanded) updateExpandedLists()
    }

    private fun updateCollapsedCounts() {
        for (type in ElevationType.entries) {
            val count = repository.getCount(type)
            collapsedBadges[type]?.let { badge ->
                if (count > 0) {
                    badge.text = count.toString()
                    badge.visibility = View.VISIBLE
                } else {
                    badge.visibility = View.GONE
                }
            }
        }
    }

    private fun updateExpandedLists() {
        val total = repository.getTotalCount()
        expandedTotalLabel?.text = if (total == 1) "1 item" else "$total items"

        for (type in ElevationType.entries) {
            val count = repository.getCount(type)
            expandedPills[type]?.text = if (count > 0) "${type.title} · $count" else type.title

            val col = expandedContainers[type] ?: continue
            col.removeAllViews()
            val items = repository.getItems(type)

            if (items.isEmpty()) {
                val empty = TextView(this).apply {
                    text = "Hold 🎤 or tap +"
                    setTextColor(cDim)
                    textSize = 11f
                    gravity = Gravity.CENTER
                    setPadding(dp(4), dp(24), dp(4), dp(24))
                    setOnClickListener { showDamageItemDialog(type, null) }
                }
                col.addView(empty)
                continue
            }

            for (item in items) {
                val row = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER_VERTICAL
                    background = solidBg(cRowBg, 9, cBorderSubtle, 1)
                    setPadding(dp(8), dp(6), dp(6), dp(6))
                    layoutParams = LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = dp(5) }
                }
                val txt = TextView(this).apply {
                    text = item.text
                    setTextColor(cWhite)
                    textSize = 11.5f
                    typeface = Typeface.DEFAULT_BOLD
                    layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
                    setOnClickListener { showDamageItemDialog(type, item) }
                }
                val del = TextView(this).apply {
                    text = "×"
                    setTextColor(cMuted)
                    textSize = 15f
                    typeface = Typeface.DEFAULT_BOLD
                    gravity = Gravity.CENTER
                    setPadding(dp(6), dp(2), dp(4), dp(2))
                    setOnClickListener { repository.removeItem(type, item.id) }
                }
                row.addView(txt)
                row.addView(del)
                col.addView(row)
            }
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // OVERLAY DIALOGS (OBSIDIAN + GOLD)
    // ─────────────────────────────────────────────────────────────────────────

    private fun showDamageItemDialog(type: ElevationType, existing: ScopeDamageItem?) {
        val ec = colorsFor(type)
        val isEdit = existing != null

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = gradientBg(cCardTop, cBg, 22, cBorder, 1)
            setPadding(dp(18), dp(18), dp(18), dp(18))
        }

        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                bottomMargin = dp(12)
            }
        }
        val pill = TextView(this).apply {
            text = type.title
            setTextColor(ec.accent)
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            background = solidBg(ec.bg, 9, ec.border, 1)
            setPadding(dp(10), dp(4), dp(10), dp(4))
        }
        val title = TextView(this).apply {
            text = if (isEdit) "Edit Damage" else "Add Damage"
            setTextColor(cWhite)
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                marginStart = dp(10)
            }
        }
        headerRow.addView(pill)
        headerRow.addView(title)
        card.addView(headerRow)

        val input = EditText(this).apply {
            hint = "e.g. 36 by 72 window screen times 2"
            setHintTextColor(cDim)
            setTextColor(cWhite)
            textSize = 15f
            background = solidBg(cInset, 12, cBorder, 1)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            minLines = 2
            gravity = Gravity.TOP or Gravity.START
            if (existing != null) {
                setText(existing.text)
                setSelection(existing.text.length)
            }
        }
        card.addView(input)

        // Quick unit & multiplier chips
        val chipScroll = HorizontalScrollView(this).apply {
            isHorizontalScrollBarEnabled = false
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(10)
            }
        }
        val chipRow = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        for (token in listOf("SQFT", "LF", "FT", "SQ", "x2", "x3", "x4")) {
            val chip = TextView(this).apply {
                text = token
                setTextColor(cGold)
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                background = solidBg(cRowBg, 9, cBorder, 1)
                setPadding(dp(10), dp(6), dp(10), dp(6))
                layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = dp(6)
                }
                setOnClickListener {
                    val ed = input.text ?: return@setOnClickListener
                    val start = input.selectionStart.coerceAtLeast(0)
                    val end = input.selectionEnd.coerceAtLeast(0)
                    val min = minOf(start, end)
                    val max = maxOf(start, end)
                    val needLead = min > 0 && !ed[min - 1].isWhitespace()
                    val needTrail = token !in setOf("x2", "x3", "x4") && (max >= ed.length || !ed[max].isWhitespace())
                    val ins = (if (needLead) " " else "") + token + (if (needTrail) " " else "")
                    ed.replace(min, max, ins)
                    input.setSelection((min + ins.length).coerceAtMost(ed.length))
                }
            }
            chipRow.addView(chip)
        }
        chipScroll.addView(chipRow)
        card.addView(chipScroll)

        // Live preview box
        val preview = TextView(this).apply {
            visibility = View.GONE
            setTextColor(cGold)
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            background = solidBg(cRowBg, 10, Color.parseColor("#5C4A1E"), 1)
            setPadding(dp(10), dp(8), dp(10), dp(8))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(10)
            }
        }
        card.addView(preview)

        fun refreshPreview(raw: String) {
            val t = raw.trim()
            if (t.isEmpty()) {
                preview.visibility = View.GONE
                return
            }
            val formatted = if (isEdit) {
                DamageSpeechParser.formatSingleUtterance(t)
            } else {
                DamageSpeechParser.parse(t).joinToString("  •  ")
            }
            if (formatted.isNotBlank() && formatted != t) {
                preview.text = "Formats as: $formatted"
                preview.visibility = View.VISIBLE
            } else {
                preview.visibility = View.GONE
            }
        }
        refreshPreview(input.text.toString())
        input.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) { refreshPreview(s?.toString() ?: "") }
        })

        // Buttons row
        val btnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(14)
            }
        }

        val dialog = AlertDialog.Builder(this).setView(card).create()

        if (isEdit && existing != null) {
            val delBtn = TextView(this).apply {
                text = "Delete"
                setTextColor(cDanger)
                textSize = 13.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                background = solidBg(cDangerBg, 14, cDangerBorder, 1)
                setPadding(dp(12), dp(11), dp(12), dp(11))
                layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 0.9f).apply { marginEnd = dp(8) }
                setOnClickListener {
                    repository.removeItem(type, existing.id)
                    dialog.dismiss()
                }
            }
            btnRow.addView(delBtn)
        }

        val cancelBtn = TextView(this).apply {
            text = "Cancel"
            setTextColor(cMuted)
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cCardTop, 14, cBorder, 1)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) }
            setOnClickListener { dialog.dismiss() }
        }
        val saveBtn = TextView(this).apply {
            text = if (isEdit) "Save" else "Add"
            setTextColor(cGoldInk)
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = gradientBg(cGoldTop, cGoldBot, 14)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1.1f)
            setOnClickListener {
                val raw = input.text.toString().trim()
                if (raw.isNotEmpty()) {
                    if (isEdit && existing != null) {
                        val formatted = DamageSpeechParser.formatSingleUtterance(raw)
                        repository.updateItem(type, existing.id, formatted.ifBlank { raw })
                    } else {
                        val items = DamageSpeechParser.parse(raw)
                        repository.addItems(type, if (items.isNotEmpty()) items else listOf(raw))
                    }
                }
                dialog.dismiss()
            }
        }
        btnRow.addView(cancelBtn)
        btnRow.addView(saveBtn)
        card.addView(btnRow)

        dialog.window?.let { win ->
            win.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            win.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE)
            win.setType(overlayWindowType())
        }
        dialog.show()
        input.requestFocus()
    }

    private fun showClearConfirmDialog() {
        val count = repository.getTotalCount()
        if (count == 0) {
            Toast.makeText(this, "Scope sheet is already empty", Toast.LENGTH_SHORT).show()
            return
        }
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = gradientBg(cCardTop, cBg, 22, cBorder, 1)
            setPadding(dp(20), dp(20), dp(20), dp(20))
        }
        val title = TextView(this).apply {
            text = "Clear Scope Sheet?"
            setTextColor(cWhite)
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
        }
        val msg = TextView(this).apply {
            text = "Remove all $count recorded damage ${if (count == 1) "item" else "items"} across Front, Right, Back, and Left?"
            setTextColor(cMuted)
            textSize = 13.5f
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                topMargin = dp(8)
                bottomMargin = dp(16)
            }
        }
        val dialog = AlertDialog.Builder(this).setView(card).create()
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val cancel = TextView(this).apply {
            text = "Cancel"
            setTextColor(cMuted)
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cCardTop, 14, cBorder, 1)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = dp(8) }
            setOnClickListener { dialog.dismiss() }
        }
        val confirm = TextView(this).apply {
            text = "Clear All"
            setTextColor(cDanger)
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = solidBg(cDangerBg, 14, cDangerBorder, 1)
            setPadding(dp(12), dp(11), dp(12), dp(11))
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                repository.clearAll()
                Toast.makeText(this@FloatingScopeService, "Scope sheet cleared", Toast.LENGTH_SHORT).show()
                dialog.dismiss()
            }
        }
        row.addView(cancel)
        row.addView(confirm)
        card.addView(title)
        card.addView(msg)
        card.addView(row)

        dialog.window?.let { win ->
            win.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            win.setType(overlayWindowType())
        }
        dialog.show()
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CLIPBOARD & DIAGRAM EXPORT
    // ─────────────────────────────────────────────────────────────────────────

    private fun copyElevationText(type: ElevationType) {
        val text = repository.formatElevationText(type)
        if (text.isBlank()) {
            Toast.makeText(this, "${type.title} list is empty", Toast.LENGTH_SHORT).show()
            return
        }
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("${type.title} Damages", text))
        Toast.makeText(this, "${type.title} copied!", Toast.LENGTH_SHORT).show()
    }

    private fun copyAllText() {
        if (repository.getTotalCount() == 0) {
            Toast.makeText(this, "No damages recorded yet", Toast.LENGTH_SHORT).show()
            return
        }
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText("Exterior Scope Summary", repository.formatAllText()))
        Toast.makeText(this, "All elevations copied!", Toast.LENGTH_SHORT).show()
    }

    private fun exportDiagramImage() {
        if (isExportingDiagram) return
        isExportingDiagram = true
        expandedSaveBtn?.text = "Saving..."
        expandedSaveBtn?.isEnabled = false

        Thread {
            val bitmap = DiagramExporter.generateDiagramBitmap(repository)
            val uri = DiagramExporter.saveToGallery(this, bitmap)
            mainHandler.post {
                isExportingDiagram = false
                expandedSaveBtn?.isEnabled = true
                if (uri != null) {
                    vibrateDevice(45)
                    expandedSaveBtn?.text = "✓ Saved!"
                    Toast.makeText(this, "✓ Diagram saved to Photos!", Toast.LENGTH_SHORT).show()
                    mainHandler.postDelayed({ expandedSaveBtn?.text = "Save PNG" }, 2000)
                } else {
                    expandedSaveBtn?.text = "Save PNG"
                    Toast.makeText(this, "Failed to save image", Toast.LENGTH_SHORT).show()
                }
            }
        }.start()
    }

    private fun shareDiagramImage() {
        Thread {
            val bitmap = DiagramExporter.generateDiagramBitmap(repository)
            val intent = DiagramExporter.createShareIntent(this, bitmap).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            mainHandler.post {
                startActivity(Intent.createChooser(intent, "Share Exterior Scope Sheet").apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
            }
        }.start()
    }

    private fun vibrateDevice(ms: Long) {
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator?.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(ms)
            }
        } catch (_: Exception) {}
    }

    // ─────────────────────────────────────────────────────────────────────────
    // SPEECH LISTENER
    // ─────────────────────────────────────────────────────────────────────────

    override fun onListeningStarted(elevation: ElevationType) {
        setElevationButtonActive(elevation, true)
        showLiveFeedback("Listening for ${elevation.title}…", autoHideDelayMs = 0)
    }

    override fun onPartialResult(elevation: ElevationType, partialText: String) {
        val preview = DamageSpeechParser.formatSingleUtterance(partialText)
        showLiveFeedback("🎤 $preview", autoHideDelayMs = 0)
    }

    override fun onResults(elevation: ElevationType, parsedItems: List<String>) {
        setElevationButtonActive(elevation, false)
        if (parsedItems.isNotEmpty()) {
            repository.addItems(elevation, parsedItems)
            val summary = if (parsedItems.size == 1) "✓ ${parsedItems[0]}" else "✓ Added ${parsedItems.size} items"
            showLiveFeedback(summary, autoHideDelayMs = 2200)
        } else {
            showLiveFeedback("No speech heard", autoHideDelayMs = 1200)
        }
    }

    override fun onError(elevation: ElevationType, errorMsg: String) {
        setElevationButtonActive(elevation, false)
        showLiveFeedback("⚠ $errorMsg", autoHideDelayMs = 1500)
    }

    override fun onListeningEnded(elevation: ElevationType) {
        setElevationButtonActive(elevation, false)
        scheduleHideFeedback(800)
    }

    private fun showLiveFeedback(message: String, autoHideDelayMs: Long = 0) {
        cancelPendingHideFeedback()
        collapsedFeedbackView?.apply {
            text = message
            visibility = View.VISIBLE
        }
        expandedFeedbackView?.apply {
            text = message
            visibility = View.VISIBLE
        }
        if (autoHideDelayMs > 0) scheduleHideFeedback(autoHideDelayMs)
    }

    private fun scheduleHideFeedback(delayMs: Long) {
        cancelPendingHideFeedback()
        hideFeedbackRunnable = Runnable {
            collapsedFeedbackView?.visibility = View.GONE
            expandedFeedbackView?.visibility = View.GONE
        }
        mainHandler.postDelayed(hideFeedbackRunnable!!, delayMs)
    }

    private fun cancelPendingHideFeedback() {
        hideFeedbackRunnable?.let {
            mainHandler.removeCallbacks(it)
            hideFeedbackRunnable = null
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        notifyStateChanged(false)
        repository.removeListener(repositoryListener)
        cancelPendingHideFeedback()
        speechManager.destroy()
        if (collapsedRoot?.isAttachedToWindow == true) windowManager.removeView(collapsedRoot)
        if (expandedRoot?.isAttachedToWindow == true) windowManager.removeView(expandedRoot)
    }

    companion object {
        const val CHANNEL_ID = "seeker_scope_overlay_channel"
        const val NOTIFICATION_ID = 4201

        @Volatile
        var isRunning: Boolean = false
            private set

        private val stateListeners = CopyOnWriteArrayList<(Boolean) -> Unit>()

        fun addStateListener(listener: (Boolean) -> Unit) {
            stateListeners.add(listener)
        }

        fun removeStateListener(listener: (Boolean) -> Unit) {
            stateListeners.remove(listener)
        }

        private fun notifyStateChanged(running: Boolean) {
            isRunning = running
            for (listener in stateListeners) {
                try {
                    listener(running)
                } catch (_: Exception) {}
            }
        }
    }
}
