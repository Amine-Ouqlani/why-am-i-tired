plugins {
    id("com.android.application")
}

android {
    namespace = "fr.ouqlani.whyamitired"
    compileSdk = 37

    defaultConfig {
        applicationId = "fr.ouqlani.whyamitired"
        minSdk = 26          // Android 8.0
        targetSdk = 35
        versionCode = 1
        versionName = "0.9.0"
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// The web app (index.html, css, js, icons) lives in the folder above android/.
// It is copied into the APK at every build, so the app and the website are always the same code.
val copyWeb by tasks.registering(Sync::class) {
    from(rootDir.parentFile) {
        include("index.html", "manifest.webmanifest", "css/**", "js/**", "icons/**")
    }
    into(file("build/webassets/web"))
}
android.sourceSets["main"].assets.srcDir(file("build/webassets"))
tasks.named("preBuild") { dependsOn(copyWeb) }

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.gms:play-services-location:21.3.0") // Sleep API
}
