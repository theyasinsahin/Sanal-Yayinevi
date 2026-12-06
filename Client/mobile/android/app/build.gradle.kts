import java.util.Properties

plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Release signing: android/key.properties (never committed; see
// mobile-docs/stage-3/google_sign_in_setup.md). Google sign-in on Android is
// bound to the SHA-1 of the certificate that signs the installed APK, so each
// signing key (debug, upload, Play App Signing) needs its own fingerprint in
// the Android OAuth client.
val allowDebugSigning = System.getenv("BETIK_ALLOW_DEBUG_SIGNING") == "1"
val keyProperties = Properties().apply {
    val file = rootProject.file("key.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

android {
    namespace = "tr.betik.app"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        // Permanent store identity (Google Play cannot change it after the first upload).
        applicationId = "tr.betik.app"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        // Uses the version code from pubspec.yaml. When using split APKs, 1000 * ABI_VERSION
        // is added automatically by Flutter. (https://developer.android.com/studio/build/configure-apk-splits#configure-APK-versions)
        // You can force using the value of versionCode by specifying the `-P force-version-code-ignoring-abi=true`
        // flag during build.
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    signingConfigs {
        if (keyProperties.getProperty("storeFile") != null) {
            create("release") {
                storeFile = file(keyProperties.getProperty("storeFile"))
                storePassword = keyProperties.getProperty("storePassword")
                keyAlias = keyProperties.getProperty("keyAlias")
                keyPassword = keyProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            // Upload key from key.properties. Without it a release build is refused
            // (see the guard below) instead of silently using the debug key, which
            // Google Play rejects and which would also break Google sign-in.
            signingConfig = signingConfigs.findByName("release")
                ?: if (allowDebugSigning) signingConfigs.getByName("debug") else null
        }
    }
}

// `BETIK_ALLOW_DEBUG_SIGNING=1 flutter run --release` keeps local release-mode
// runs possible; such a build is never distributable.
gradle.taskGraph.whenReady {
    val releaseArtifact = allTasks.any { task ->
        task.name.contains("Release") && listOf("assemble", "bundle", "package").any { task.name.startsWith(it) }
    }
    if (releaseArtifact && android.signingConfigs.findByName("release") == null && !allowDebugSigning) {
        throw GradleException(
            "Release builds need android/key.properties (storeFile, storePassword, keyAlias, keyPassword). " +
                "For a local, non-distributable test build set BETIK_ALLOW_DEBUG_SIGNING=1.",
        )
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
