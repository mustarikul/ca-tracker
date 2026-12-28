plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val releaseVersionName: String = (project.findProperty("releaseVersionName") as String?) ?: "1.0.0"
val releaseVersionCode: Int = (project.findProperty("releaseVersionCode") as String?)?.toIntOrNull() ?: 10000

android {
    namespace = "com.catracker.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.catracker.app"
        minSdk = 26
        targetSdk = 35
        versionCode = releaseVersionCode
        versionName = releaseVersionName
    }

    val keystoreFile = file("release-keystore.jks")
    val hasSigningEnv = keystoreFile.exists() &&
        !System.getenv("KEYSTORE_PASSWORD").isNullOrEmpty() &&
        !System.getenv("KEY_ALIAS").isNullOrEmpty() &&
        !System.getenv("KEY_PASSWORD").isNullOrEmpty()

    signingConfigs {
        if (hasSigningEnv) {
            create("release") {
                storeFile = keystoreFile
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            if (hasSigningEnv) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
        debug {
            applicationIdSuffix = ".debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.material:material:1.12.0")
}
