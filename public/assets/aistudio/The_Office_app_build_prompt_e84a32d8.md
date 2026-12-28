# The Office: app build prompt

Prepared 28 December 2026

## Task

Design and build the best possible app from this brief. In your preview window, show my phone screen and the widgets side by side. The final deliverable is an installable APK.

- App name: CA Tracker
- Package name: com.catracker.app
- Type: Android app (.apk)
- Device: Pixel 8a, Android 17
- Purpose: track my professional journey as a student of the Institute of Chartered Accountants of Bangladesh (ICAB)

## ICAB structure

- **Certificate Level (study features show “Coming Soon”, but grades and passes still count):** Assurance; Accounting; Business, Technology and Finance; Management Information; Principles of Taxation; Business Laws; Information Technology
- **Professional Level:** Audit and Assurance; Financial Accounting and Reporting; Business Strategy and Technology; Financial Management; Business Planning: Taxation and Compliance; Corporate Laws and Practices; IT Governance
- **Advanced Level:** Corporate Reporting; Strategic Business Management and Leadership; Case Study

## Journey and overall progress

- The journey has two requirements: completing the articleship period and passing all papers. The articleship counts as complete only when I confirm it. Never show negative days before it starts or after it ends.
- At first launch, I set the articleship start and end dates (editable later).
- Overall progress is papers passed out of total papers. The total is 17, including the 7 Certificate Level papers. I can enter papers already passed or exempted at any time.
- Show articleship progress as a separate indicator.

## Exam preparation

Preparation has two steps for each paper:

1. Study the chapters. Each chapter has three parts: Chapter Contents, Interactive Questions and Self-Test Questions. I mark each part done or not done, and a chapter is complete only when all three are done.
2. Solve past question papers. The default target is the past 10 sessions, and I can set a higher one. Only the latest sessions count, rolling forward, so a new session pushes out the oldest. The target cannot exceed the number of sessions listed.

| Component | Share of paper progress |
| --- | --- |
| Past papers (solved out of my target) | 30% |
| Chapter Contents | 20% |
| Interactive Questions | 20% |
| Self-Test Questions | 30% |

Within the three chapter components, weight each chapter using the attached file. Default: if a paper’s chapter weights do not total 100%, scale them proportionally. Default: if a chapter lacks one of the three parts, scale up the other shares. Track Case Study by past cases and study hours only.

## Sessions and results

- The next session is May 2027. Exact dates are not announced, so start from 1 May 2027, let me change the date, and show a countdown. Once the timetable is out, I can set a date for each paper. After the last paper, move on to November 2027.
- For each upcoming session, I choose my target papers. Papers with results still pending can be chosen too, marked provisional.
- Log which papers I sat and my grade for each one in every session. Until results are out, show Planned or Result pending. Once a paper is passed or exempted, later entries never change that.
- Show the number of attempts taken for every paper. When I retake a paper, its ticks carry over and a revision round starts. Default: the round is a fresh checklist of chapter parts and past papers with its own progress bar.
- **Hall of Shame:** for each failed attempt (grade C, D or E), let me log improvement points for the next one.

Past paper sessions, newest first (editable, so new sessions can be added):

November 2026; May 2026; November–December 2025; July–August 2025; March–April 2025; November–December 2024; July–August 2024; March–April 2024; November–December 2023; July 2023; March–April 2023; November–December 2022; July–August 2022; March–April 2022

## Grades

Record ICAB grades and work out passes and attempts from them.

| Grade | Meaning | Counts as passed | Counts as attempt |
| --- | --- | --- | --- |
| A | Passed with distinction | Yes | Yes |
| B | Passed | Yes | Yes |
| C | Not quite up to pass standard | No | Yes |
| D | Considerably below pass standard | No | Yes |
| E | Very poor | No | Yes |
| F | Not appeared | No | No |
| ex | Exempted | Yes | No |
| ep | Earlier passed | Yes, counted once | No |
| cn | Conversion course yet to be completed | Default: not until completed | Default: No |

F is not a fail, so it never goes to the Hall of Shame.

Older result sheets say Business Strategy and Tax Planning & Compliance. Default: treat these as Business Strategy and Technology and Business Planning: Taxation and Compliance.

## Eligibility

When I choose a paper I am not yet eligible for, warn me with the reason, but let me choose it. Default: an exempted paper counts as passed. The rules below follow [ICAB’s notice of 22 July 2025](https://www.icab.org.bd/icabadmin/uploads/ckeditor/1388Students%20Enrolment%20Notice%20%28%20pl%20&%20al%20flexible%20menditory%20classes%20Session.pdf).

| Paper | Needs first |
| --- | --- |
| Audit and Assurance | Assurance |
| Financial Accounting and Reporting | Accounting |
| Business Strategy and Technology | Business, Technology and Finance |
| Financial Management | Business, Technology and Finance |
| Business Planning: Taxation and Compliance | Principles of Taxation |
| Corporate Laws and Practices | Business Laws |
| IT Governance | Information Technology |
| Corporate Reporting | All Certificate papers; Audit and Assurance; Financial Accounting and Reporting |
| Strategic Business Management and Leadership | All Certificate papers; Business Strategy and Technology; Financial Management |
| Case Study | All Certificate papers; no other Advanced paper left unattempted (they can be sat together) |

## Study hour tracking

- A focus study session mode. Be creative here.
- Manual logging as an alternative.
- Each entry records what I studied: paper, chapter and part, or which past paper.
- Show study progress for the upcoming session based on my target papers.

The focus timer keeps running when the screen locks or the app is closed, and shows a notification. I can edit or delete any study entry.

## Navigation

A floating navigation bar switches between tabs.

## Design

Follow Material 3 Expressive throughout, including areas not listed here.

- Fluid motion, shape morphing, motion physics and motion schemes, spatial springs, transitions and haptics.
- Expressive components, shapes, elevation, iconography, spacing and arrangements.
- Contained loading indicator for short waits.
- Material 3 Expressive typography only (default: Google Sans Flex, bundled in the app). No monospace fonts anywhere, including timers and countdowns.
- Built-in Material 3 Expressive date and time inputs. Never use the system pickers.

## Widgets and settings

- A widget with an animated shape showing days left until my articleship ends. Use Remote Compose for the animation.
- Add any other widgets you think are interesting.
- Settings include dark mode switching (default: System, Light, Dark) and the app update option.

## Releases, updates and signing

- Publish incremental releases through GitHub Actions, each with the APK and source code.
- Sign every release using the secrets in my repository, so updates install over the old version and keep my data.
- The in-app updater uses GitHub Releases without calling the GitHub API, to avoid rate limits.
- When an update is available, show summary release notes. Show a progress bar while it downloads.
- Repository: \[add link\]
- Signing secret names: \[add names\]

## Data safety and installation

- Export and import all my data as a file, and turn on Android’s automatic backup.
- Every update must keep existing data, including when the database structure changes.
- Remind me to keep an offline copy of the signing key, since GitHub secrets cannot be read back.
- Before the first install, walk me through registering com.catracker.app under a free limited-distribution account for Android developer verification, whose [global rollout starts January 2027](https://www.heise.de/en/news/Starting-January-2027-Google-expands-Android-developer-verification-worldwide-11534186.html).

## Attachments

- Icon image: make a Material 3 Expressive app icon based on it.
- Chapter weightage file (.csv).
