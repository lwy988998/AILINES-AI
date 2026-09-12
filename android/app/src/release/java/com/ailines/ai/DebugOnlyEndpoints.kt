package com.ailines.ai

/**
 * release 构建的调试入口占位。
 *
 * 正式包不保留任何旧 IP / 明文 HTTP 入口：这里为空字符串，
 * 调用方会把它当作"不存在"，因此不会进入白名单，也不会被打包进 DEX 字符串。
 */
object DebugOnlyEndpoints {
    const val LEGACY_PREVIEW_URL: String = ""
}
