package com.example

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.MediaStore
import android.util.Base64
import android.view.Surface
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.example.ui.theme.MyApplicationTheme
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.util.Locale
import kotlin.math.abs

private const val LOCAL_HOST = "spinarena.local"
private const val GAME_ENTRY_URL = "https://$LOCAL_HOST/index.html"

class MainActivity : ComponentActivity() {

  private var gameWebView: WebView? = null
  private var gyroController: GyroscopeController? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    hideSystemBars()

    val mainHandler = Handler(Looper.getMainLooper())
    val controller = GyroscopeController(
      context = this,
      mainHandler = mainHandler,
      onDelta = { dYaw, dPitch ->
        val js = String.format(
          Locale.US,
          "window.onGyroDelta && window.onGyroDelta(%.6f, %.6f);",
          dYaw,
          dPitch
        )
        gameWebView?.evaluateJavascript(js, null)
      },
      onCalibrated = {
        gameWebView?.evaluateJavascript(
          "window.onGyroCalibrated && window.onGyroCalibrated();",
          null
        )
      }
    )
    gyroController = controller

    setContent {
      MyApplicationTheme {
        ArenaWebViewHost(
          gyroController = controller,
          onWebViewCreated = { webView -> gameWebView = webView },
          onExitRequested = { finish() }
        )
      }
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      hideSystemBars()
    }
  }

  override fun onResume() {
    super.onResume()
    gyroController?.onResume()
    gameWebView?.onResume()
    gameWebView?.evaluateJavascript("window.onAppResume && window.onAppResume();", null)
  }

  override fun onPause() {
    gyroController?.onPause()
    gameWebView?.evaluateJavascript("window.onAppPause && window.onAppPause();", null)
    gameWebView?.onPause()
    super.onPause()
  }

  override fun onDestroy() {
    gyroController?.onPause()
    super.onDestroy()
  }

  private fun hideSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }
}

@Composable
private fun ArenaWebViewHost(
  gyroController: GyroscopeController,
  onWebViewCreated: (WebView) -> Unit,
  onExitRequested: () -> Unit,
) {
  val context = LocalContext.current
  val mainHandler = remember { Handler(Looper.getMainLooper()) }
  val bridge = remember { OfflineGameBridge(context, mainHandler, gyroController) }
  val webView = remember { createConfiguredWebView(context, bridge) }

  DisposableEffect(webView) {
    onWebViewCreated(webView)
    onDispose {
      gyroController.onPause()
      webView.stopLoading()
      webView.destroy()
    }
  }

  BackHandler {
    webView.evaluateJavascript(
      "(function(){ return window.onAndroidBack ? window.onAndroidBack() : false; })()"
    ) { result ->
      if (result != "true") {
        onExitRequested()
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFF1F1230))
      .testTag("game_container")
  ) {
    AndroidView(
      modifier = Modifier
        .fillMaxSize()
        .testTag("game_webview"),
      factory = { webView }
    )
  }
}

@SuppressLint("SetJavaScriptEnabled")
private fun createConfiguredWebView(
  context: Context,
  bridge: OfflineGameBridge,
): WebView {
  return WebView(context).apply {
    layoutParams = ViewGroup.LayoutParams(
      ViewGroup.LayoutParams.MATCH_PARENT,
      ViewGroup.LayoutParams.MATCH_PARENT
    )
    setBackgroundColor(android.graphics.Color.rgb(31, 18, 48))
    setLayerType(View.LAYER_TYPE_HARDWARE, null)
    isHapticFeedbackEnabled = false
    overScrollMode = View.OVER_SCROLL_NEVER

    settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      mediaPlaybackRequiresUserGesture = false
      allowFileAccess = false
      allowContentAccess = false
      useWideViewPort = true
      loadWithOverviewMode = true
      setSupportZoom(false)
      builtInZoomControls = false
      displayZoomControls = false
      cacheMode = WebSettings.LOAD_DEFAULT
    }

    addJavascriptInterface(bridge, "AndroidBridge")

    webChromeClient = object : WebChromeClient() {
      override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean = true
    }

    webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?
      ): WebResourceResponse? {
        val url = request?.url ?: return emptyNotFoundResponse()
        if (url.host != LOCAL_HOST) {
          return emptyNotFoundResponse()
        }
        val rawPath = url.path?.trimStart('/').orEmpty().ifEmpty { "index.html" }
        val safePath = rawPath.replace("..", "")
        return try {
          val stream = context.assets.open(safePath)
          WebResourceResponse(guessMimeType(safePath), "UTF-8", stream)
        } catch (_: IOException) {
          emptyNotFoundResponse()
        }
      }
    }

    loadUrl(GAME_ENTRY_URL)
  }
}

private fun emptyNotFoundResponse(): WebResourceResponse {
  return WebResourceResponse(
    "text/plain",
    "UTF-8",
    404,
    "Not Found",
    emptyMap(),
    ByteArrayInputStream(ByteArray(0))
  )
}

private fun guessMimeType(path: String): String {
  return when {
    path.endsWith(".html") -> "text/html"
    path.endsWith(".js") -> "application/javascript"
    path.endsWith(".css") -> "text/css"
    path.endsWith(".json") -> "application/json"
    path.endsWith(".svg") -> "image/svg+xml"
    path.endsWith(".png") -> "image/png"
    path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
    else -> "application/octet-stream"
  }
}

private class GyroscopeController(
  private val context: Context,
  private val mainHandler: Handler,
  private val onDelta: (Float, Float) -> Unit,
  private val onCalibrated: () -> Unit,
) : SensorEventListener {

  private val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
  private val gyroSensor: Sensor? = sensorManager?.getDefaultSensor(Sensor.TYPE_GYROSCOPE)

  @Volatile
  private var enabled = false
  private var registered = false
  private var lastTimestampNs = 0L

  private var biasX = 0f
  private var biasY = 0f
  private var calibRemaining = 0
  private var calibSumX = 0f
  private var calibSumY = 0f

  private var accumYaw = 0f
  private var accumPitch = 0f
  private var lastDispatchMs = 0L

  fun hasGyroscope(): Boolean = gyroSensor != null

  fun setEnabled(enable: Boolean): Boolean {
    if (enable && gyroSensor == null) {
      enabled = false
      stopListening()
      return false
    }
    enabled = enable
    if (enable) {
      startListening()
    } else if (calibRemaining <= 0) {
      stopListening()
    }
    return true
  }

  fun calibrate(): Boolean {
    if (gyroSensor == null) return false
    calibSumX = 0f
    calibSumY = 0f
    calibRemaining = CALIBRATION_SAMPLES
    accumYaw = 0f
    accumPitch = 0f
    lastTimestampNs = 0L
    if (!registered) {
      startListening()
    }
    return true
  }

  fun onResume() {
    if (enabled || calibRemaining > 0) {
      startListening()
    }
  }

  fun onPause() {
    stopListening()
  }

  private fun startListening() {
    val sensor = gyroSensor ?: return
    if (registered) return
    lastTimestampNs = 0L
    accumYaw = 0f
    accumPitch = 0f
    registered = sensorManager?.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME) == true
  }

  private fun stopListening() {
    if (!registered) return
    sensorManager?.unregisterListener(this)
    registered = false
    lastTimestampNs = 0L
    accumYaw = 0f
    accumPitch = 0f
  }

  @Suppress("DEPRECATION")
  private fun getDisplayRotation(): Int {
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      context.display?.rotation ?: Surface.ROTATION_90
    } else {
      (context.getSystemService(Context.WINDOW_SERVICE) as? WindowManager)
        ?.defaultDisplay?.rotation ?: Surface.ROTATION_90
    }
  }

  override fun onSensorChanged(event: SensorEvent) {
    if (event.sensor.type != Sensor.TYPE_GYROSCOPE) return

    if (calibRemaining > 0) {
      calibSumX += event.values[0]
      calibSumY += event.values[1]
      calibRemaining--
      if (calibRemaining == 0) {
        biasX = calibSumX / CALIBRATION_SAMPLES
        biasY = calibSumY / CALIBRATION_SAMPLES
        lastTimestampNs = event.timestamp
        if (!enabled) {
          stopListening()
        }
        mainHandler.post { onCalibrated() }
      }
      return
    }

    if (!enabled) return

    if (lastTimestampNs == 0L) {
      lastTimestampNs = event.timestamp
      return
    }
    val dt = ((event.timestamp - lastTimestampNs) / 1_000_000_000f).coerceIn(0f, 0.08f)
    lastTimestampNs = event.timestamp

    val vx = event.values[0] - biasX
    val vy = event.values[1] - biasY

    var wx: Float
    var wy: Float
    when (getDisplayRotation()) {
      Surface.ROTATION_0 -> {
        wx = vx
        wy = vy
      }
      Surface.ROTATION_90 -> {
        wx = -vy
        wy = vx
      }
      Surface.ROTATION_180 -> {
        wx = -vx
        wy = -vy
      }
      Surface.ROTATION_270 -> {
        wx = vy
        wy = -vx
      }
      else -> {
        wx = -vy
        wy = vx
      }
    }

    if (abs(wx) < DEADZONE_RAD_S) wx = 0f
    if (abs(wy) < DEADZONE_RAD_S) wy = 0f

    accumYaw += wy * dt
    accumPitch += wx * dt

    val nowMs = SystemClock.uptimeMillis()
    if (nowMs - lastDispatchMs >= 16L && (accumYaw != 0f || accumPitch != 0f)) {
      val dYaw = accumYaw
      val dPitch = accumPitch
      accumYaw = 0f
      accumPitch = 0f
      lastDispatchMs = nowMs
      mainHandler.post { onDelta(dYaw, dPitch) }
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

  private companion object {
    const val CALIBRATION_SAMPLES = 18
    const val DEADZONE_RAD_S = 0.012f
  }
}

private class OfflineGameBridge(
  private val context: Context,
  private val mainHandler: Handler,
  private val gyroController: GyroscopeController,
) {
  @JavascriptInterface
  fun hasGyroscope(): Boolean = gyroController.hasGyroscope()

  @JavascriptInterface
  fun setGyroEnabled(enabled: Boolean): Boolean {
    return gyroController.setEnabled(enabled)
  }

  @JavascriptInterface
  fun calibrateGyroscope(): Boolean {
    return gyroController.calibrate()
  }

  @JavascriptInterface
  fun saveScreenshot(dataUrl: String) {
    try {
      val base64Part = dataUrl.substringAfter("base64,", "")
      if (base64Part.isEmpty()) return
      val bytes = Base64.decode(base64Part, Base64.DEFAULT)
      val bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) ?: return
      val filename = "SpinBottleArena_${System.currentTimeMillis()}.png"

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val values = ContentValues().apply {
          put(MediaStore.Images.Media.DISPLAY_NAME, filename)
          put(MediaStore.Images.Media.MIME_TYPE, "image/png")
          put(
            MediaStore.Images.Media.RELATIVE_PATH,
            "${Environment.DIRECTORY_PICTURES}/SpinTheBottleArena"
          )
          put(MediaStore.Images.Media.IS_PENDING, 1)
        }
        val resolver = context.contentResolver
        val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
        if (uri != null) {
          resolver.openOutputStream(uri)?.use { out ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
          }
          values.clear()
          values.put(MediaStore.Images.Media.IS_PENDING, 0)
          resolver.update(uri, values, null, null)
          showToast("Screenshot saved to Pictures!")
        }
      } else {
        val dir = context.getExternalFilesDir(Environment.DIRECTORY_PICTURES) ?: context.filesDir
        if (!dir.exists()) dir.mkdirs()
        val file = File(dir, filename)
        FileOutputStream(file).use { out ->
          bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        }
        showToast("Screenshot saved!")
      }
      bitmap.recycle()
    } catch (_: Exception) {
      showToast("Could not save screenshot")
    }
  }

  private fun showToast(message: String) {
    mainHandler.post {
      Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
    }
  }
}
