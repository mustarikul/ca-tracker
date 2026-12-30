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

### Exam Sittings, Archive & Failsafes
- Split Settings into **Exam sittings** and **Past paper archive** with reference-aware delete warnings (keeping graded exam history and logged study hours safe) and automatic transition of past sittings into the archive on exam day.
- Hardened active upcoming session logic across Journey, Sessions, and widgets so past or unknown sittings cannot be selected as upcoming, with built-in May 2027 & November 2027 presets.
- Future sittings are excluded from the rolling 10-paper readiness count and separated cleanly in the **Papers → Past Papers** checklist.
- Unknown/earlier sessions now always sort first and display **Date unknown** instead of a placeholder date.

### Study Timer, Results & Visual Polish
- Kept **Papers** stat cards clean and symmetrical by removing the extra remaining count label under **Readiness**.
- Eliminated timer state drift and attributed completed focus sessions to the revision round active when the timer started.
- **Log past result** and quick failure logging now require explicit paper and grade selection before saving, marking already-passed papers clearly.

