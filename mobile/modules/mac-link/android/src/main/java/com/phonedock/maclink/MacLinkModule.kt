package com.phonedock.maclink

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.Build
import android.provider.Settings
import android.util.Base64
import android.util.Log
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MacLinkModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val bonjour: NsdManager
    get() = context.getSystemService(NsdManager::class.java)

  private var server: MacLinkServer? = null
  private var announcement: NsdManager.RegistrationListener? = null

  override fun definition() = ModuleDefinition {
    Name("MacLink")

    Events("onConnected", "onMessage", "onDisconnected", "onBlocked")

    Constant("deviceName") {
      Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME) ?: Build.MODEL
    }

    AsyncFunction("start") { phoneId: String, phoneName: String, macId: String, key: String ->
      stop()
      val next = MacLinkServer(phoneId, phoneName, macId, Base64.decode(key, Base64.URL_SAFE), events)
      server = next
      next.start()
      announce(phoneId, next.port)
    }

    AsyncFunction<Unit>("stop") { stop() }

    Function("send") { text: String -> server?.send(text) }

    OnDestroy { stop() }
  }

  private val events = object : MacLinkServer.Listener {
    override fun onConnected(macName: String) = sendEvent("onConnected", mapOf("name" to macName))
    override fun onMessage(text: String) = sendEvent("onMessage", mapOf("text" to text))
    override fun onDisconnected() = sendEvent("onDisconnected")
  }

  private fun announce(phoneId: String, port: Int) {
    val service = NsdServiceInfo().apply {
      serviceName = phoneId
      serviceType = SERVICE_TYPE
      setPort(port)
    }
    val listener = object : NsdManager.RegistrationListener {
      override fun onServiceRegistered(info: NsdServiceInfo) = Unit
      override fun onServiceUnregistered(info: NsdServiceInfo) = Unit
      override fun onUnregistrationFailed(info: NsdServiceInfo, error: Int) = Unit
      override fun onRegistrationFailed(info: NsdServiceInfo, error: Int) {
        Log.w(TAG, "Android could not announce the phone on the network, error $error")
      }
    }
    announcement = listener
    bonjour.registerService(service, NsdManager.PROTOCOL_DNS_SD, listener)
  }

  @Synchronized
  private fun stop() {
    announcement?.let { listener ->
      try {
        bonjour.unregisterService(listener)
      } catch (e: IllegalArgumentException) {
        Log.w(TAG, "The phone was not being announced", e)
      }
    }
    announcement = null
    server?.close()
    server = null
  }

  companion object {
    private const val TAG = "MacLink"
    private const val SERVICE_TYPE = "_phonedock._tcp"
  }
}
