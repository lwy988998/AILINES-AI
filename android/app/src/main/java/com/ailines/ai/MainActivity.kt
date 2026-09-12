package com.ailines.ai

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.view.View
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.Toast

/**
 * AILINES AI Android 客户端壳。
 *
 * 只做三件事：原生 Splash / 加载状态 → 承载远程 AILINES 页面 → 原生返回与外部链接处理。
 * 不复制任何业务代码，业务始终来自服务器。
 *
 * 安全取舍：不添加任何 JavaScript bridge（addJavascriptInterface），
 * 远程网页拿不到任何原生能力。
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private lateinit var loadingView: View
    private lateinit var errorView: View

    /** 首屏加载完成前才显示全屏加载层，页面内导航不再闪加载层。 */
    private var firstLoadFinished = false

    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.web_view)
        loadingView = findViewById(R.id.loading_view)
        errorView = findViewById(R.id.error_view)

        findViewById<Button>(R.id.retry_button).setOnClickListener { reconnect() }

        configureWebView()

        Log.i(TAG, "AILINES Client v${AppConfig.CLIENT_VERSION}, target=${AppConfig.APP_URL}")

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(AppConfig.APP_URL)
        }
    }

    // -----------------------------------------------------------------------
    // WebView 配置
    // -----------------------------------------------------------------------

    @SuppressLint("SetJavaScriptEnabled")
    @Suppress("DEPRECATION")
    private fun configureWebView() {
        val settings = webView.settings

        // Next.js / React 必须开启 JavaScript 与 DOM Storage，否则登录与页面都会失效
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true

        // 不做浏览器式缩放
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.textZoom = 100

        // 移动端 viewport 正常
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = false

        settings.mediaPlaybackRequiresUserGesture = true
        settings.javaScriptCanOpenWindowsAutomatically = false
        // window.open 不走第二个窗口，而是留在当前 WebView（外部链接由 shouldOverrideUrlLoading 拦截）
        settings.setSupportMultipleWindows(false)
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW

        // 禁止 file:// 页面读取本地或访问网络
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false

        // Cookie 持久化：只开启，绝不清理（登录状态要跨重启保留）
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true)

        webView.setBackgroundColor(0xFFFFFFFF.toInt())
        webView.isVerticalScrollBarEnabled = true
        webView.webViewClient = AilinesWebViewClient()
        webView.webChromeClient = AilinesChromeClient()

        // 页面触发下载时交给系统处理，避免"点了没反应"
        webView.setDownloadListener { url, _, _, _, _ -> openExternally(url) }

        if (BuildConfig.DEBUG) {
            WebView.setWebContentsDebuggingEnabled(true)
        }
    }

    // -----------------------------------------------------------------------
    // 加载 / 断网状态
    // -----------------------------------------------------------------------

    private fun showFirstLoad() {
        if (firstLoadFinished) return
        loadingView.visibility = View.VISIBLE
        errorView.visibility = View.GONE
    }

    private fun hideLoading() {
        firstLoadFinished = true
        if (loadingView.visibility == View.VISIBLE) {
            loadingView.animate().alpha(0f).setDuration(220).withEndAction {
                loadingView.visibility = View.GONE
                loadingView.alpha = 1f
            }.start()
        }
    }

    /** 显示客户端自己的错误界面（不暴露 Chromium / Nginx 的原始报错）。 */
    private fun showError() {
        firstLoadFinished = true
        loadingView.visibility = View.GONE
        errorView.visibility = View.VISIBLE
        webView.visibility = View.INVISIBLE
    }

    /** 重新连接：网络恢复后直接进入 AILINES，不需要重启 App。 */
    private fun reconnect() {
        errorView.visibility = View.GONE
        webView.visibility = View.VISIBLE
        firstLoadFinished = false
        showFirstLoad()
        webView.loadUrl(AppConfig.APP_URL)
    }

    // -----------------------------------------------------------------------
    // 导航：App 内 / 系统浏览器
    // -----------------------------------------------------------------------

    private fun openExternally(url: String) {
        if (!AppConfig.isExternalHttpUrl(url)) return
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (error: ActivityNotFoundException) {
            Toast.makeText(this, R.string.external_link_failed, Toast.LENGTH_SHORT).show()
        } catch (error: Exception) {
            Log.w(TAG, "open external failed: ${error.javaClass.simpleName}")
        }
    }

    private inner class AilinesWebViewClient : WebViewClient() {

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url.toString()
            if (AppConfig.isInternalUrl(url)) return false // AILINES 自己的链接留在 App 内
            openExternally(url)                            // B站 / GitHub / 第三方 → 系统浏览器
            return true
        }

        @Deprecated("兼容旧 WebView", ReplaceWith("shouldOverrideUrlLoading(view, request)"))
        override fun shouldOverrideUrlLoading(view: WebView, url: String): Boolean {
            if (AppConfig.isInternalUrl(url)) return false
            openExternally(url)
            return true
        }

        override fun onPageStarted(view: WebView, url: String, favicon: Bitmap?) {
            super.onPageStarted(view, url, favicon)
            if (!firstLoadFinished && AppConfig.isInternalUrl(url)) showFirstLoad()
        }

        override fun onPageFinished(view: WebView, url: String) {
            super.onPageFinished(view, url)
            if (AppConfig.isInternalUrl(url)) hideLoading()
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            super.onReceivedError(view, request, error)
            if (request.isForMainFrame && AppConfig.isInternalUrl(request.url.toString())) showError()
        }

        override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
            super.onReceivedHttpError(view, request, errorResponse)
            // 502 / 503 / 504：拦掉 Nginx 原始错误页，换成客户端界面
            if (request.isForMainFrame && errorResponse.statusCode >= 500 && AppConfig.isInternalUrl(request.url.toString())) {
                showError()
            }
        }
    }

    // -----------------------------------------------------------------------
    // 文件选择（上传图片 / 文件）
    // -----------------------------------------------------------------------

    private inner class AilinesChromeClient : WebChromeClient() {

        override fun onShowFileChooser(
            webView: WebView,
            filePathCallback: ValueCallback<Array<Uri>>,
            fileChooserParams: FileChooserParams,
        ): Boolean {
            fileChooserCallback?.onReceiveValue(null)
            fileChooserCallback = filePathCallback
            return try {
                startActivityForResult(fileChooserParams.createIntent(), FILE_CHOOSER_REQUEST)
                true
            } catch (error: ActivityNotFoundException) {
                fileChooserCallback = null
                false
            }
        }
    }

    @Deprecated("startActivityForResult 仍是最小依赖下的可用方案")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != FILE_CHOOSER_REQUEST) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }

        val callback = fileChooserCallback
        fileChooserCallback = null
        if (callback == null) return

        val uris: Array<Uri>? = if (resultCode == RESULT_OK && data != null) {
            val clip = data.clipData
            when {
                clip != null -> Array(clip.itemCount) { index -> clip.getItemAt(index).uri }
                data.data != null -> arrayOf(data.data!!)
                else -> null
            }
        } else {
            null
        }
        callback.onReceiveValue(uris)
    }

    // -----------------------------------------------------------------------
    // 返回键 / 生命周期
    // -----------------------------------------------------------------------

    @Deprecated("enableOnBackInvokedCallback=false 时仍走这里")
    override fun onBackPressed() {
        when {
            // 断网界面：按返回直接退出 App（不困住用户）
            errorView.visibility == View.VISIBLE -> {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
            // 有历史：先回上一页，绝不一次退出
            webView.canGoBack() -> webView.goBack()
            // 无历史但不在首页：先回首页
            !isAtHome() -> webView.loadUrl(AppConfig.APP_URL)
            // 已在首页：正常退出
            else -> {
                @Suppress("DEPRECATION")
                super.onBackPressed()
            }
        }
    }

    private fun isAtHome(): Boolean {
        val current = webView.url ?: return true
        return current.trimEnd('/') == AppConfig.APP_URL.trimEnd('/')
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() {
        super.onPause()
        // 让 Cookie 落到磁盘，保证重启后仍是登录状态
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        webView.destroy()
        super.onDestroy()
    }

    private companion object {
        const val TAG = "AILINESClient"
        const val FILE_CHOOSER_REQUEST = 1001
    }
}
