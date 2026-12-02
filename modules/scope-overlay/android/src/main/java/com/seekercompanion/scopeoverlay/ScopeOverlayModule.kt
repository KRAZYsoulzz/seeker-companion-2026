package com.seekercompanion.scopeoverlay

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ScopeOverlayModule : Module() {

    private var repoListener: (() -> Unit)? = null
    private var stateListener: ((Boolean) -> Unit)? = null

    override fun definition() = ModuleDefinition {
        Name("ScopeOverlay")

        Events("onScopeUpdated", "onServiceStateChanged")

        OnCreate {
            val ctx = appContext.reactContext ?: return@OnCreate
            val repo = ScopeRepository.getInstance(ctx)
            val rListener: () -> Unit = {
                sendEvent("onScopeUpdated", mapOf("json" to repo.toJsonString()))
            }
            val sListener: (Boolean) -> Unit = { running ->
                sendEvent("onServiceStateChanged", mapOf("running" to running))
            }
            repoListener = rListener
            stateListener = sListener
            repo.addListener(rListener)
            FloatingScopeService.addStateListener(sListener)
        }

        OnDestroy {
            val ctx = appContext.reactContext
            if (ctx != null) {
                repoListener?.let { ScopeRepository.getInstance(ctx).removeListener(it) }
            }
            stateListener?.let { FloatingScopeService.removeStateListener(it) }
            repoListener = null
            stateListener = null
        }

        Function("hasOverlayPermission") {
            val ctx = appContext.reactContext ?: return@Function false
            Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)
        }

        Function("requestOverlayPermission") {
            val ctx = appContext.reactContext
            if (ctx != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${ctx.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                ctx.startActivity(intent)
            }
        }

        Function("hasMicPermission") {
            val ctx = appContext.reactContext ?: return@Function false
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        }

        Function("isRunning") {
            FloatingScopeService.isRunning
        }

        Function("startOverlay") {
            val ctx = appContext.reactContext ?: return@Function false
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(ctx)
            val hasMic = ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
            if (!canOverlay || !hasMic) return@Function false

            val intent = Intent(ctx, FloatingScopeService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent)
            } else {
                ctx.startService(intent)
            }
            // Move app to background so user is immediately over their camera/CRM app
            appContext.currentActivity?.moveTaskToBack(true)
            true
        }

        Function("stopOverlay") {
            val ctx = appContext.reactContext
            if (ctx != null) {
                ctx.stopService(Intent(ctx, FloatingScopeService::class.java))
            }
        }

        Function("getItemsJson") {
            val ctx = appContext.reactContext ?: return@Function "{}"
            ScopeRepository.getInstance(ctx).toJsonString()
        }

        Function("setItemsJson") { json: String ->
            val ctx = appContext.reactContext
            if (ctx != null) {
                // notify = false to avoid bouncing an event right back into JS
                ScopeRepository.getInstance(ctx).replaceFromJson(json, notify = false)
            }
        }
    }
}
