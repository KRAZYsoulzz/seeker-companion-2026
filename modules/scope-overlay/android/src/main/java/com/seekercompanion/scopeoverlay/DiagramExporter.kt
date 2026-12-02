package com.seekercompanion.scopeoverlay

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object DiagramExporter {

    private const val BITMAP_WIDTH = 2000
    private const val BITMAP_HEIGHT = 2400
    private const val DIVIDER_THICKNESS = 36f
    private const val PILL_WIDTH = 420f
    private const val PILL_HEIGHT = 160f
    private const val PILL_CORNER_RADIUS = 32f

    private val COLOR_BACKGROUND = Color.WHITE
    private val COLOR_DIVIDER = Color.parseColor("#1A1A1A")
    private val COLOR_PILL_BG = Color.parseColor("#5A5E66")
    private val COLOR_PILL_TEXT = Color.WHITE
    private val COLOR_DAMAGE_TEXT = Color.parseColor("#C82333")

    fun generateDiagramBitmap(repository: ScopeRepository): Bitmap {
        val bitmap = Bitmap.createBitmap(BITMAP_WIDTH, BITMAP_HEIGHT, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(COLOR_BACKGROUND)

        val halfW = BITMAP_WIDTH / 2f
        val halfH = BITMAP_HEIGHT / 2f

        val dividerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_DIVIDER
            style = Paint.Style.STROKE
            strokeWidth = DIVIDER_THICKNESS
        }
        canvas.drawLine(halfW, 0f, halfW, BITMAP_HEIGHT.toFloat(), dividerPaint)
        canvas.drawLine(0f, halfH, BITMAP_WIDTH.toFloat(), halfH, dividerPaint)

        drawQuadrant(canvas, ElevationType.FRONT, repository.getItems(ElevationType.FRONT).map { it.text }, RectF(0f, 0f, halfW, halfH))
        drawQuadrant(canvas, ElevationType.RIGHT, repository.getItems(ElevationType.RIGHT).map { it.text }, RectF(halfW, 0f, BITMAP_WIDTH.toFloat(), halfH))
        drawQuadrant(canvas, ElevationType.BACK, repository.getItems(ElevationType.BACK).map { it.text }, RectF(0f, halfH, halfW, BITMAP_HEIGHT.toFloat()))
        drawQuadrant(canvas, ElevationType.LEFT, repository.getItems(ElevationType.LEFT).map { it.text }, RectF(halfW, halfH, BITMAP_WIDTH.toFloat(), BITMAP_HEIGHT.toFloat()))

        return bitmap
    }

    private fun drawQuadrant(canvas: Canvas, type: ElevationType, items: List<String>, bounds: RectF) {
        val centerX = bounds.centerX()
        val topY = bounds.top + 60f

        val pillRect = RectF(centerX - PILL_WIDTH / 2f, topY, centerX + PILL_WIDTH / 2f, topY + PILL_HEIGHT)
        val pillBgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_PILL_BG
            style = Paint.Style.FILL
        }
        canvas.drawRoundRect(pillRect, PILL_CORNER_RADIUS, PILL_CORNER_RADIUS, pillBgPaint)

        val pillTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_PILL_TEXT
            textSize = 90f
            typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val textBaseline = pillRect.centerY() - ((pillTextPaint.descent() + pillTextPaint.ascent()) / 2f)
        canvas.drawText(type.title, centerX, textBaseline, pillTextPaint)

        if (items.isEmpty()) return

        val maxTextWidth = bounds.width() - 100f
        val startY = topY + PILL_HEIGHT + 90f
        val availableHeight = bounds.bottom - startY - 40f

        var baseTextSize = 68f
        var baseLineSpacing = 86f
        var itemGap = 16f

        val mediumTypeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        val testPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = baseTextSize
            typeface = mediumTypeface
        }

        val allWrappedLines = mutableListOf<DrawnLine>()
        for ((itemIndex, item) in items.withIndex()) {
            var isFirstLineOfItem = itemIndex > 0
            for (sub in item.split("\n")) {
                for (w in wrapText(sub, testPaint, maxTextWidth)) {
                    allWrappedLines.add(DrawnLine(w, isFirstLineOfItem))
                    isFirstLineOfItem = false
                }
            }
        }

        val gapCount = allWrappedLines.count { it.isNewItem }
        val totalNeededHeight = (allWrappedLines.size * baseLineSpacing) + (gapCount * itemGap)
        if (totalNeededHeight > availableHeight && allWrappedLines.isNotEmpty()) {
            val scale = (availableHeight / totalNeededHeight).coerceIn(0.55f, 1.0f)
            baseTextSize *= scale
            baseLineSpacing *= scale
            itemGap *= scale
        }

        val damageTextPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = COLOR_DAMAGE_TEXT
            textSize = baseTextSize
            typeface = mediumTypeface
            textAlign = Paint.Align.CENTER
        }

        var currentY = startY
        for (drawn in allWrappedLines) {
            if (drawn.isNewItem) currentY += itemGap
            if (currentY > bounds.bottom - 20f) break
            canvas.drawText(drawn.text, centerX, currentY, damageTextPaint)
            currentY += baseLineSpacing
        }
    }

    private data class DrawnLine(val text: String, val isNewItem: Boolean)

    private fun wrapText(text: String, paint: Paint, maxWidth: Float): List<String> {
        val trimmed = text.trim()
        if (trimmed.isEmpty()) return emptyList()
        if (paint.measureText(trimmed) <= maxWidth) return listOf(trimmed)

        val words = trimmed.split(" ")
        val lines = mutableListOf<String>()
        var currentLine = StringBuilder()
        for (word in words) {
            val candidate = if (currentLine.isEmpty()) word else "$currentLine $word"
            if (paint.measureText(candidate) <= maxWidth) {
                currentLine = StringBuilder(candidate)
            } else {
                if (currentLine.isNotEmpty()) lines.add(currentLine.toString())
                currentLine = StringBuilder(word)
            }
        }
        if (currentLine.isNotEmpty()) lines.add(currentLine.toString())
        return if (lines.isNotEmpty()) lines else listOf(trimmed)
    }

    fun saveToGallery(context: Context, bitmap: Bitmap): Uri? {
        val timeStamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        val fileName = "Seeker_Scope_$timeStamp.png"
        try {
            val values = ContentValues().apply {
                put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                put(MediaStore.Images.Media.DATE_ADDED, System.currentTimeMillis() / 1000)
                put(MediaStore.Images.Media.DATE_TAKEN, System.currentTimeMillis())
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/SeekerScope")
                    put(MediaStore.Images.Media.IS_PENDING, 1)
                }
            }
            val resolver = context.contentResolver
            val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
            if (uri != null) {
                resolver.openOutputStream(uri)?.use { out ->
                    bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
                    out.flush()
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.clear()
                    values.put(MediaStore.Images.Media.IS_PENDING, 0)
                    resolver.update(uri, values, null, null)
                }
                return uri
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            @Suppress("DEPRECATION")
            val picturesDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES)
            val appDir = File(picturesDir, "SeekerScope").apply { mkdirs() }
            val file = File(appDir, fileName)
            FileOutputStream(file).use { out ->
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
                out.flush()
            }
            MediaScannerConnection.scanFile(context, arrayOf(file.absolutePath), arrayOf("image/png"), null)
            return Uri.fromFile(file)
        } catch (e: Exception) {
            e.printStackTrace()
        }
        return null
    }

    fun createShareIntent(context: Context, bitmap: Bitmap): Intent {
        val cachePath = File(context.cacheDir, "scope_exports").apply { mkdirs() }
        val file = File(cachePath, "seeker_scope_sheet.png")
        FileOutputStream(file).use { out ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        }
        val fileUri: Uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.scopeoverlay.fileprovider",
            file
        )
        return Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, fileUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }
}
