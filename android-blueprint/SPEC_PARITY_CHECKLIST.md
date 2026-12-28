# CA Tracker (`com.catracker.app`) — Exact Release Parity Specification

Use this checklist to guarantee 1-to-1 parity between the approved Pixel 8a preview and the native Android 17 release APK (`v1.0.0`).

## 1. First-Time Initialization & Personal Profile
- Runs automatically on fresh install before showing the floating navigation bar.
- **Step 1 — Profile & Articleship:**
  - Full Name
  - ICAB Registration No.
  - Firm Name
  - Principal Name
  - Articleship status (`Not started`, `In progress`, `Completed`)
  - Start & End Dates (built-in Material 3 Expressive date picker, never system picker)
  - Completion cannot be marked complete unless `today > endDate`.
- **Step 2 — Already Passed Papers:**
  - Select any of the 17 ICAB papers already passed/exempted, its grade (`A`, `B`, `ex`, `ep`, `cn`), and exact session (built-in list + custom session entry).
- Continues seamlessly into the app thereafter. Personal info remains editable anytime from **Settings → Personal information**.

## 2. Journey Screen
- **Welcome Header:** Displays `Welcome, <FirstName>`, Full Name, ICAB Registration No., Firm Name, and Principal Name cleanly at the top.
- **Papers Passed Card (Requirement 1 of 2):** Shows `X / 17` with level breakdowns (`Certificate`, `Professional`, `Advanced`) and a **continuously animated Material 3 Expressive wavy progress bar**.
- **Articleship Sundial Hero Card (Requirement 2 of 2):**
  - Clean symmetric 12-lobe Material 3 Expressive sundial medallion with rounded precision arc progress ring and centered days-left figure (never negative before start or after end).
  - **No "Confirm done" button** on the hero card (lives solely inside Edit Dates once the end date has elapsed).
- **Upcoming Session Countdown Card:** May 2027 starting 1 May 2027 (editable via M3 Expressive date picker) with days/hours/minutes countdown and target papers list.

## 3. Papers & Weighted Preparation
- All 17 ICAB papers (Certificate Level study features show `"Coming Soon"`, grades/passes still count toward `17` and eligibility).
- Exact 162 chapters and weights from `icab_professional_advanced_tracker_08c0bb0c.csv`.
- Formula: `30%` rolling latest N past papers (default 10, max = sessions count) + `20%` Chapter Contents + `20%` Interactive Questions + `30%` Self-Test Questions. Auto-rescales if chapter weights ≠ 100% or if a chapter lacks a part.
- Case Study tracked by past cases + study hours only.
- Retaking starts a fresh Revision Round checklist with its own progress bar while carrying over base ticks.

## 4. Sessions, Grades, Eligibility & Hall of Shame
- ICAB grades: `A`, `B`, `C`, `D`, `E`, `F`, `ex`, `ep`, `cn`. Passes lock permanently.
- `F` (Not appeared) never counts as an attempt and never enters Hall of Shame.
- Hall of Shame tracks improvement points for grades `C`, `D`, and `E` only.
- Legacy result sheet mapping: `Business Strategy` → `Business Strategy and Technology`; `Tax Planning & Compliance` → `Business Planning: Taxation and Compliance`.
- Eligibility rules follow ICAB Notice of 22 July 2025 (warns clearly with reason, allows override; pending results selectable as provisional).

## 5. Study Focus Mode & Logs
- Breathing morphing M3 Expressive focus orb (`Pomodoro`, `Deep Flow`, `Stopwatch`).
- Wall-clock foreground service keeps running when screen locks or app closes, with persistent notification.
- Manual logging, editing, and deletion with built-in M3 Expressive Date, Time, and Duration pickers.

## 6. Design, Icon, Color & Motion
- **Typography:** Google Sans Flex everywhere (tabular lining figures on numbers/timers/countdowns; zero monospace fonts anywhere).
- **App Icon:** Crimson `#960E14` background with transparent, background-removed `CA` monogram (`public/assets/ca-monogram-transparent.png`) centered inside a generous safe zone — zero seam in Default, Tonal, or Monochrome adaptive layers. No app-icon shape picker in Settings.
- **Color Theme Options:** `CA` (ICAB crimson `#9A141A` default) and `System` (Android 17 Dynamic Color `dynamicLightColorScheme`/`dynamicDarkColorScheme`).
- **Dark Mode:** `System` (default), `Light`, `Dark`.
- **Motion:** Always Material 3 Expressive (`MotionScheme.expressive()` — no motion-scheme toggle in Settings).

## 7. Widgets, Releases & Backup
- Remote Compose 12-lobe symmetric sundial widget showing articleship days left (never negative).
- Additional synced widgets: May 2027 countdown, 17-paper progress, and live quick focus timer.
- GitHub Actions signed APK + source code release workflow (`.github/workflows/release.yml`), zero-API updater via `releases/latest/download/version.json`.
- JSON export/import + Android Auto Backup (`backup_rules.xml`, `data_extraction_rules.xml`).
- Offline signing key backup reminder + January 2027 Android developer verification checklist for `com.catracker.app`.
