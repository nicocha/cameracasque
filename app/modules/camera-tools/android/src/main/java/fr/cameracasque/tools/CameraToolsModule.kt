package fr.cameracasque.tools

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.net.ConnectivityManager
import android.net.Uri
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.wifi.WifiNetworkSpecifier
import android.os.Build
import android.os.PatternMatcher
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.nio.ByteBuffer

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

    // Cuts [start, end] s out of a local video without re-encoding (from the keyframe before `start`).
    // Returns the new file's URL, in the cache folder; the caller deletes it.
    AsyncFunction("trim") { src: String, start: Double, end: Double ->
      val input = Uri.parse(src).path!!
      val out = File(appContext.cacheDirectory, File(input).nameWithoutExtension + "-clip.mp4")
      val extractor = MediaExtractor()
      val muxer: MediaMuxer
      try {
        extractor.setDataSource(input)
        out.delete()
        muxer = MediaMuxer(out.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
      } catch (e: Exception) {
        extractor.release()
        throw e
      }
      try {
        val tracks = HashMap<Int, Int>()
        for (i in 0 until extractor.trackCount) {
          val format = extractor.getTrackFormat(i)
          val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
          if (!mime.startsWith("video/") && !mime.startsWith("audio/")) continue
          extractor.selectTrack(i)
          tracks[i] = muxer.addTrack(format)
          if (format.containsKey(MediaFormat.KEY_ROTATION)) muxer.setOrientationHint(format.getInteger(MediaFormat.KEY_ROTATION))
        }
        val startUs = (start * 1e6).toLong()
        val endUs = (end * 1e6).toLong()
        extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        // ponytail: fixed 8 MB sample buffer, enough for a 4K keyframe; read KEY_MAX_INPUT_SIZE if one ever overflows
        val buffer = ByteBuffer.allocate(8 shl 20)
        val info = MediaCodec.BufferInfo()
        var first = -1L
        muxer.start()
        while (true) {
          val size = extractor.readSampleData(buffer, 0)
          if (size < 0) break
          val time = extractor.sampleTime
          if (time > endUs) break
          if (first < 0) first = time
          if (time >= first) {
            info.set(0, size, time - first, if (extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
            muxer.writeSampleData(tracks[extractor.sampleTrackIndex]!!, buffer, info)
          }
          extractor.advance()
        }
        muxer.stop()
      } finally {
        muxer.release()
        extractor.release()
      }
      Uri.fromFile(out).toString()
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
