# CA Tracker

**Your Chartered Accountancy journey in one place.** An Android app for ICAB students to follow articleship, exam papers and study hours.

[**Download the latest release**](https://github.com/mustarikul/ca-tracker/releases/latest) · [Report an issue](https://github.com/mustarikul/ca-tracker/issues)

> Early-stage, independent project. Not an official ICAB app.

<p>
<img src="docs/slide-02.jpg" width="48%" alt="Journey dashboard">
<img src="docs/slide-03.jpg" width="48%" alt="Exam session countdown">
<img src="docs/slide-05.jpg" width="48%" alt="Deep Flow focus timer">
<img src="docs/slide-07.jpg" width="48%" alt="Themes and widgets">
</p>

## Features

- **Articleship:** countdown and progress over the training period
- **Papers:** 17 papers across Certificate, Professional and Advanced levels
- **Syllabus:** chapter checklists, past papers and revision rounds
- **Exam sessions:** countdown, target papers, exam dates and results
- **Study:** Deep Flow timer, stopwatch, Quiet mode, logs and streaks
- **Widgets:** articleship, exam countdown, study rhythm and qualification progress
- **Design:** Material 3 Expressive, light and dark, seven colour themes
- **Backups:** JSON export and import

## Install

Requires Android 8.0 or later.

1. Download the APK from [Releases](https://github.com/mustarikul/ca-tracker/releases/latest).
2. Open it and allow installation from that source if asked.

Your device may show a caution because the app is distributed outside the Play Store and can install its own updates. Review the code and permissions before installing.

## Privacy

No account is needed and your records are stored on your device. The app contacts GitHub to check for and download updates. If Android backup is on, widget data (such as firm name, articleship dates and progress) may be included in it.

## Build from source

Needs Node.js 22, JDK 17, Gradle 8.9 and the Android SDK.

```sh
npm install --legacy-peer-deps
npm run build
mkdir -p android/app/src/main/assets/www
cp -r dist/* android/app/src/main/assets/www/
cd android && gradle assembleDebug
```

## Contributing

Feedback, bug reports and ideas are welcome through [Issues](https://github.com/mustarikul/ca-tracker/issues). Please open one before a large pull request.

## License

[MIT](LICENSE)
