# CA Tracker (`com.catracker.app`) — Android Release & Verification Blueprint

This folder holds the Android configuration blueprints referenced by the live CA Tracker preview:

- `backup_rules.xml` & `data_extraction_rules.xml` — enables Android Auto Backup so your Room database and preferences survive device changes and updates.
- `RemoteComposeArticleshipWidget.kt` — Kotlin blueprint for the animated scalloped Articleship days-left widget (zero negative days, confirms completion manually).
- `../.github/workflows/release.yml` — GitHub Actions workflow that builds signed incremental APKs with your repository secrets and attaches `version.json` so the in-app updater checks `releases/latest/download/version.json` without hitting the rate-limited GitHub REST API.

## Offline Signing Key Reminder

GitHub Actions secrets **cannot be read back** once saved. Keep an encrypted offline backup of:
1. `release-keystore.jks`
2. `ANDROID_KEYSTORE_PASSWORD`
3. `ANDROID_KEY_ALIAS`
4. `ANDROID_KEY_PASSWORD`

If you lose this keystore, future APKs cannot install over your existing app data without uninstalling first.

## Android Developer Verification (January 2027 Rollout)

Before your first install on Pixel 8a (Android 17):
1. Open Google Play Console and create a **free limited-distribution developer account** (no public store listing required).
2. Complete one-time developer identity verification.
3. Register package name **`com.catracker.app`** with your release keystore's SHA-256 fingerprint.
4. Reference guide: https://www.heise.de/en/news/Starting-January-2027-Google-expands-Android-developer-verification-worldwide-11534186.html
