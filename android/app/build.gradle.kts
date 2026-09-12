// AILINES AI Android 客户端壳 —— app 模块
//
// 刻意不引入任何 AndroidX / 第三方依赖：这是一个只承载远程 Web 的原生壳，
// 依赖越少，构建越稳，攻击面也越小。
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// 服务器地址可以在构建时覆盖：./gradlew assembleDebug -PailinesAppUrl=https://example.com
val ailinesAppUrl: String = (project.findProperty("ailinesAppUrl") as String?)?.trim().orEmpty()

android {
    namespace = "com.ailines.ai"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.ailines.ai"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "0.1.0"

        buildConfigField("String", "AILINES_APP_URL", "\"$ailinesAppUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
        }
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // 注意：这里不注入任何签名配置。assembleRelease 产出的是未签名 APK，
            // 正式发布需要自行配置 keystore（见仓库 README）。
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}
