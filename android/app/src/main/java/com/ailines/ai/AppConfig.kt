package com.ailines.ai

import android.net.Uri

/**
 * AILINES AI Android 客户端壳 —— 统一配置（唯一地址来源）。
 *
 * 服务器地址只在这里定义，不在其它文件里散落硬编码。
 *
 * 正式互联网地址：https://lwy1025.top（HTTPS，不需要明文例外）
 * 旧的 IP:39001 仅作为预览 / 应急调试入口保留，不作为正式资源地址。
 */
object AppConfig {

    /** 客户端壳版本，用于日志与关于信息（不显示在主界面）。 */
    const val CLIENT_VERSION = "0.1.0"

    /** 正式生产地址（HTTPS）。 */
    const val PRODUCTION_URL = "https://lwy1025.top"

    /** 本地开发地址：10.0.2.2 是 Android 模拟器访问宿主机的固定地址。 */
    const val DEVELOPMENT_URL = "http://10.0.2.2:3000"

    /**
     * 旧预览入口：只在 debug 构建里存在（见 DebugOnlyEndpoints 的 debug/release 两份实现）。
     * release 包里既没有这个地址，也没有对应的明文 HTTP 例外。
     */
    private val legacyPreviewUrl: String? = DebugOnlyEndpoints.LEGACY_PREVIEW_URL.ifEmpty { null }

    /** 构建时可覆盖：./gradlew assembleDebug -PailinesAppUrl=https://example.com */
    private val configuredUrl: String = BuildConfig.AILINES_APP_URL.trim()

    /** App 实际加载的地址。 */
    val APP_URL: String = normalize(if (configuredUrl.isNotEmpty()) configuredUrl else PRODUCTION_URL)

    /**
     * 允许在 App 内导航的 host 白名单。
     * 其它 host 一律交给系统浏览器，绝不判断"只要是 http 就允许"。
     */
    private val allowedHosts: Set<String> = buildList {
        val sources = listOfNotNull(PRODUCTION_URL, DEVELOPMENT_URL, legacyPreviewUrl, APP_URL, "http://localhost:3000")
        for (url in sources) {
            runCatching { Uri.parse(normalize(url)) }.getOrNull()?.host?.let { add(it) }
        }
        // www 也要能在 App 内打开（它会 301 到 apex）
        add("www.lwy1025.top")
    }.toSet()

    /** 是否属于 AILINES 自身地址（允许留在 WebView 内）。 */
    fun isInternalUrl(url: String): Boolean {
        val parsed = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val scheme = parsed.scheme?.lowercase()
        if (scheme != "http" && scheme != "https") return false
        return allowedHosts.contains(parsed.host)
    }

    /** 只允许 http/https 走系统浏览器，避免 intent:// 等奇怪 scheme。 */
    fun isExternalHttpUrl(url: String): Boolean {
        val scheme = runCatching { Uri.parse(url).scheme?.lowercase() }.getOrNull()
        return scheme == "http" || scheme == "https"
    }

    private fun normalize(value: String): String {
        val trimmed = value.trim()
        if (trimmed.isEmpty()) return trimmed
        val withScheme = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "http://$trimmed"
        return if (withScheme.endsWith("/")) withScheme else "$withScheme/"
    }
}
