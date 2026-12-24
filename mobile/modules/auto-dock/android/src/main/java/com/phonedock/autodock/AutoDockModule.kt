package com.phonedock.autodock

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AutoDockModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AutoDock")

    Events("onHide")

    OnCreate {
      DockSession.hide = ::hideDock
    }

    OnActivityEntersBackground {
      if (context.getSystemService(PowerManager::class.java).isInteractive) {
        DockSession.openedByService = false
      }
    }

    Function("getStatus") {
      mapOf(
        "running" to AutoDockService.isRunning,
        "paused" to AutoDockService.isPaused,
        "canOpenOverApps" to Settings.canDrawOverlays(context),
        "canNotify" to NotificationManagerCompat.from(context).areNotificationsEnabled(),
        "ignoresBatteryLimits" to
          context.getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(context.packageName)
      )
    }

    AsyncFunction("start") {
      ContextCompat.startForegroundService(context, Intent(context, AutoDockService::class.java))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("stop") {
      context.stopService(Intent(context, AutoDockService::class.java))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("hide") {
      hideDock()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction<Unit>("openOverlaySettings") {
      openSettings(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)
    }.runOnQueue(Queues.MAIN)

    @SuppressLint("BatteryLife")
    AsyncFunction<Unit>("requestIgnoreBatteryLimits") {
      openSettings(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS)
    }.runOnQueue(Queues.MAIN)
  }

  private fun hideDock() {
    sendEvent("onHide")
    if (DockSession.openedByService) {
      DockSession.openedByService = false
      appContext.currentActivity?.moveTaskToBack(true)
    }
  }

  private fun openSettings(action: String) {
    appContext.throwingActivity.startActivity(Intent(action, Uri.parse("package:${context.packageName}")))
  }
}
