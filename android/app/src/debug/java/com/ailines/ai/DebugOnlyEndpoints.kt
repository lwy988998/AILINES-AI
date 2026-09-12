package com.ailines.ai

/**
 * 仅 **debug 构建**存在的调试入口。
 *
 * release 构建有同名文件（`src/release/.../DebugOnlyEndpoints.kt`），里面没有任何地址，
 * 这样正式 APK 的 DEX 中不会出现旧预览 IP，也不会依赖明文 HTTP。
 */
object DebugOnlyEndpoints {
    /** 旧预览入口，仅用于开发调试。 */
    const val LEGACY_PREVIEW_URL: String = "http://103.236.84.172:39001"
}
