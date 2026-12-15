package fr.cameracasque.tools

import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.PatternMatcher
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CameraToolsModule : Module() {
  private var callback: ConnectivityManager.NetworkCallback? = null
  private val cm get() = appContext.reactContext!!.getSystemService(ConnectivityManager::class.java)

  override fun definition() = ModuleDefinition {
    Name("CameraTools")

    Constant("canJoin") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    // Android shows its own "connect to device" dialog. The request stays registered while the app runs, and the
    // whole process is bound to that network: the camera's WiFi has no internet, so Android would otherwise send
    // the app's requests over mobile data.
    AsyncFunction("join") { ssid: String, prefix: Boolean, password: String, promise: Promise ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        promise.reject("E_UNSUPPORTED", "Android 10 or later is needed", null)
        return@AsyncFunction
      }
      release()
      val spec = WifiNetworkSpecifier.Builder()
        .apply {
          if (prefix) setSsidPattern(PatternMatcher(ssid, PatternMatcher.PATTERN_PREFIX)) else setSsid(ssid)
        }
        .setWpa2Passphrase(password)
        .build()
      val request = NetworkRequest.Builder()
        .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
        .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        .setNetworkSpecifier(spec)
        .build()
      var settled = false
      val cb = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
          cm.bindProcessToNetwork(network)
          if (!settled) { settled = true; promise.resolve(null) }
        }
        override fun onUnavailable() {
          if (!settled) { settled = true; promise.reject("E_UNAVAILABLE", "Camera WiFi not joined", null) }
        }
        override fun onLost(network: Network) {
          cm.bindProcessToNetwork(null)
        }
      }
      callback = cb
      cm.requestNetwork(request, cb, 60_000)
    }

    OnDestroy { release() }
  }

  private fun release() {
    callback?.let {
      runCatching { cm.unregisterNetworkCallback(it) }
      cm.bindProcessToNetwork(null)
    }
    callback = null
  }
}
