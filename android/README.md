# Android app

The Android app = the web app (copied from the folder above at every build) shown in a WebView,
plus a native **smart alarm** that a website cannot do:

- a **system alarm clock** at the end of the wake-up window: rings even if the phone is locked or the app is closed;
- a **foreground service** that reads the motion sensor all night (phone on the mattress) and rings earlier,
  inside the window, at a restless moment (light sleep);
- Google's **Sleep API** (Play services) as a second signal: low "asleep" confidence inside the window → ring;
- a ringing screen over the lock screen, sound that gets louder, snooze 5 min;
- in the morning, the web app saves the night as sleep and shows a movement chart.

It is an estimate from movement, not a medical measurement of sleep phases.

## Build and install

1. Install Android Studio (https://developer.android.com/studio), standard setup.
2. *File → Open* → choose this `android` folder. Let Android Studio sync (it may offer to update Gradle / plugin versions: accept).
3. On the phone: enable *Developer options* and *USB debugging*, plug it in, accept the prompt on the phone.
4. Press ▶ *Run*. The app installs and opens.

Data of the website (in Chrome) and of the app are separate: the app starts empty.

## Code

```
app/build.gradle.kts            copies ../index.html, css, js, icons into the APK
MainActivity.kt                 WebView + window.AndroidAlarm bridge (start, cancel, status, lastNight, fixProblem)
Night.kt                        state of the night, system alarm, Sleep API registration, permission checks
SleepService.kt                 motion monitoring all night + ringing (sound, vibration, full-screen notification)
SleepApiReceiver.kt             receives Google Sleep API events
AlarmActivity.kt                ringing screen: "I'm up" / "Snooze 5 min"
../js/views/alarm.js            the alarm screen (web side, English + French)
```
