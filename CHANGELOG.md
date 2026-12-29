# Changelog

All major updates to **CA Tracker** are listed here and surfaced automatically inside the in-app updater whenever a new signed release is published.

## Unreleased

### Home Screen Widgets & Android 17 Morphing
- Added Android 12+ widget picker previews (`android:previewLayout`) for every widget so layouts appear clearly in the launcher picker.
- Added adaptive Light and Dark widget palettes (`values/colors.xml` and `values-night/colors.xml`) that automatically refresh when the system theme toggles.
- Wired `@android:id/background` and `@android:dimen/system_app_widget_background_radius` (API 31+) for smooth Android 17 widget-to-app launch morphing respecting Light/Dark mode.
- Introduced a refreshed 4-widget suite with deep-link tab routing:
  - **Articleship Milestone** (opens Journey)
  - **Exam Countdown** (opens Sessions)
  - **Study Rhythm & Streak** with 7-day capsule bar chart (opens Study)
  - **CA Qualification Progress** with radial ring and level bars (opens Papers)

### In-App Update Changelog
- Display structured "What's new" highlights inside the update prompt modal and Settings updater card.
- Automatically generate `changelog` arrays and formatted release notes from git commits in the signed release workflow.
