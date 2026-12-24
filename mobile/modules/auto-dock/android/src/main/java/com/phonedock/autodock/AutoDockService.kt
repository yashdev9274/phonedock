package com.phonedock.autodock

import android.app.ForegroundServiceStartNotAllowedException
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import android.view.OrientationEventListener
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner

class AutoDockService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private val detector = PostureDetector()
  private var listener: OrientationEventListener? = null

  private val settle = Runnable {
    when (detector.poll(SystemClock.uptimeMillis())) {
      Posture.SIDEWAYS -> showDock()
      Posture.UPRIGHT -> DockSession.hide?.invoke()
      null -> Unit
    }
  }

  private val screenReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = updateListening()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_ON)
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_USER_PRESENT)
    }
    ContextCompat.registerReceiver(this, screenReceiver, filter, ContextCompat.RECEIVER_EXPORTED)
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_PAUSE -> isPaused = true
      ACTION_RESUME -> isPaused = false
    }
    if (!enterForeground()) {
      stopSelf()
      return START_NOT_STICKY
    }
    isRunning = true
    updateListening()
    return START_STICKY
  }

  override fun onDestroy() {
    unregisterReceiver(screenReceiver)
    stopListening()
    isRunning = false
    isPaused = false
    super.onDestroy()
  }

  private fun enterForeground(): Boolean {
    val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
    } else {
      0
    }
    return try {
      ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type)
      true
    } catch (e: IllegalStateException) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || e !is ForegroundServiceStartNotAllowedException) throw e
      Log.w(TAG, "Android refused to restart the service from the background", e)
      false
    }
  }

  private fun updateListening() {
    val interactive = getSystemService(PowerManager::class.java).isInteractive
    val locked = getSystemService(KeyguardManager::class.java).isKeyguardLocked
    if (isPaused || !interactive || locked) stopListening() else startListening()
  }

  private fun startListening() {
    if (listener != null) return
    listener = object : OrientationEventListener(this) {
      override fun onOrientationChanged(angle: Int) {
        if (detector.onAngle(angle, SystemClock.uptimeMillis())) {
          handler.removeCallbacks(settle)
          handler.postDelayed(settle, detector.holdMs)
        }
      }
    }.also { it.enable() }
  }

  private fun stopListening() {
    listener?.disable()
    listener = null
    handler.removeCallbacks(settle)
    detector.forgetCandidate()
  }

  private fun showDock() {
    val appInFront = ProcessLifecycleOwner.get().lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
    DockSession.openedByService = !appInFront
    startActivity(
      Intent(Intent.ACTION_VIEW, Uri.parse(DOCK_URL))
        .setPackage(packageName)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
  }

  private fun buildNotification(): Notification {
    getSystemService(NotificationManager::class.java).takeIf { Build.VERSION.SDK_INT >= Build.VERSION_CODES.O }
      ?.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Automatic dock", NotificationManager.IMPORTANCE_LOW)
      )
    val openApp = PendingIntent.getActivity(
      this, 0, packageManager.getLaunchIntentForPackage(packageName), PendingIntent.FLAG_IMMUTABLE
    )
    val toggle = PendingIntent.getService(
      this,
      0,
      Intent(this, AutoDockService::class.java).setAction(if (isPaused) ACTION_RESUME else ACTION_PAUSE),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_menu_always_landscape_portrait)
      .setContentTitle(if (isPaused) "Automatic dock is paused" else "Automatic dock is on")
      .setContentText(if (isPaused) "Turning the phone does nothing" else "Turn the phone sideways to show it")
      .setContentIntent(openApp)
      .addAction(0, if (isPaused) "Resume" else "Pause", toggle)
      .setOngoing(true)
      .setSilent(true)
      .build()
  }

  companion object {
    private const val TAG = "AutoDock"
    private const val CHANNEL_ID = "auto-dock"
    private const val NOTIFICATION_ID = 1
    private const val DOCK_URL = "phonedock://dock"
    private const val ACTION_PAUSE = "com.phonedock.autodock.PAUSE"
    private const val ACTION_RESUME = "com.phonedock.autodock.RESUME"

    var isRunning = false
      private set
    var isPaused = false
      private set
  }
}
