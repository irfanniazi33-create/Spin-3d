package com.example

import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.view.ViewGroup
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

private const val LOCAL_HOST = "spinarena.local"
private const val GAME_ENTRY_URL = "https://$LOCAL_HOST/index.html"

class MainActivity : ComponentActivity() {

  private var gameWebView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    hideSystemBars()

    setContent {
      MyApplicationTheme {
        ArenaGameScreen(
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
    gameWebView?.onResume()
    gameWebView?.evaluateJavascript("window.onAppResume && window.onAppResume();", null)
  }

  override fun onPause() {
    gameWebView?.evaluateJavascript("window.onAppPause && window.onAppPause();", null)
    gameWebView?.onPause()
    super.onPause()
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
private fun ArenaGameScreen(
  onWebViewCreated: (WebView) -> Unit,
  onExitRequested: () -> Unit
) {
  val context = LocalContext.current
  val webView = remember { createConfiguredWebView(context) }

  DisposableEffect(webView) {
    onWebViewCreated(webView)
    onDispose {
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
private fun createConfiguredWebView(context: Context): WebView {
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

    addJavascriptInterface(AndroidGameBridge(context), "AndroidBridge")

    webChromeClient = object : WebChromeClient() {
      override fun onConsoleMessage(consoleMessage: ConsoleMessage): Boolean {
        return true
      }
    }

    webViewClient = object : WebViewClient() {
      override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?
      ): WebResourceResponse? {
        val url = request?.url ?: return emptyNotFoundResponse()
        if (url.host != LOCAL_HOST) {
          // Enforce 100% offline runtime with zero external requests.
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

private class AndroidGameBridge(private val context: Context) {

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
    android.os.Handler(android.os.Looper.getMainLooper()).post {
      Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
    }
  }
}
