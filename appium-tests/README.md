# NeuroSync Android Appium E2E tests

This is a native Android Appium/Selenium WebDriver test suite for NeuroSync's login,
sign-up, password visibility, role selection, and password-reset dialog. It
uses the app's Android resource IDs and includes 300 data-driven cases. The
default cases stop at client-side validation and do not create accounts or
require patient credentials.

## Requirements

- Node.js 22 or newer
- Android Studio with an Android emulator, or a connected Android phone
- Android SDK platform tools (`adb`) and `adb` on `PATH`
- Appium 4 and its UiAutomator2 driver
- A NeuroSync debug APK

From the project root, build the debug APK (the app requires `SUPABASE_URL` and
`SUPABASE_ANON_KEY` in `local.properties`):

```powershell
.\gradlew.bat :app:assembleDebug
```

By default, the APK is written to:

```text
%USERPROFILE%\.neurosync_build\app\outputs\apk\debug\app-debug.apk
```

Install Node test dependencies from the project root:

```powershell
npm --prefix appium-tests install
```

Install Appium and the Android driver if they are not already installed:

```powershell
npm install --global appium
appium driver install uiautomator2
```

Start an emulator or connect a phone. Confirm that it is listed:

```powershell
adb devices
```

Start Appium in a separate terminal:

```powershell
appium --address 127.0.0.1 --port 4723
```

In another terminal, set the debug APK path and run the test suite:

```powershell
$env:APP_PATH = "$HOME\.neurosync_build\app\outputs\apk\debug\app-debug.apk"
npm --prefix appium-tests test
```

The debug APK application ID is `com.neurosync.app.debug`. Override it only if
testing a different build:

```powershell
$env:APP_PACKAGE = 'com.neurosync.app.debug'
$env:APP_ACTIVITY = 'com.neurosync.app.ui.auth.SplashActivity'
```

On the first launch, the suite accepts the app's required consent screen before
testing login. A clean app install is recommended. `APPIUM_NO_RESET=true` keeps
existing app data; leave it unset for the default reset behavior.

## Commands

List the case catalog without starting Appium or an emulator:

```powershell
npm --prefix appium-tests run list:cases
```

Run all 300 UI cases:

```powershell
npm --prefix appium-tests test
```

Optional authenticated-login smoke test (use a dedicated test account only):

```powershell
$env:E2E_LOGIN_EMAIL = 'your-test-account-email'
$env:E2E_LOGIN_PASSWORD = 'your-test-account-password'
npm --prefix appium-tests test
```

The default test matrix does not submit valid sign-in or sign-up credentials to
Supabase. Keep test credentials in environment variables; never add them to
the test source or workbook.

## Excel workbook

Open `appium-test-cases.xlsx`. The **Summary** sheet lists the test counts,
prerequisites, and run commands. The **Test Cases** sheet has the complete
300-case catalog, with preconditions, steps, test data, expected results,
priority, automation type, and an initial `Not Run` status. Update statuses
after executing on an emulator or device.
