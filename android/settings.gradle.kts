// AILINES AI Android 客户端壳 —— Gradle 设置
//
// 依赖仓库优先使用国内镜像（开发机所在网络无法直连 maven.google.com），
// 官方源保留在镜像之后作为兜底。若在能直连 Google Maven 的网络里构建，
// 可以删掉 aliyun 那三行，不影响任何代码。

pluginManagement {
    repositories {
        maven { url = uri("https://maven.aliyun.com/repository/google") }
        maven { url = uri("https://maven.aliyun.com/repository/public") }
        maven { url = uri("https://maven.aliyun.com/repository/gradle-plugin") }
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        maven { url = uri("https://maven.aliyun.com/repository/google") }
        maven { url = uri("https://maven.aliyun.com/repository/public") }
        google()
        mavenCentral()
    }
}

rootProject.name = "AILINES AI"
include(":app")
