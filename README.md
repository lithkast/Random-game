# Type of the Undead

A first-person rail shooter for Android where your keyboard is your gun.
Zombies shamble toward you down a foggy road, and each one has a word over its head.
Type the word to shoot it. It's built to train **phone typing** speed and accuracy.

## How to play
- Start typing. Zombies whose word matches light up green as you go.
- Finish the word to fire at the nearest zombie with that word.
- Case doesn't matter. Swipe typing works. A wrong word followed by a space (or Enter) clears the bar.
- **Walkers** have normal words. **Runners** (orange eyes, wave 3+) are fast but have short words.
  **Brutes** (wave 4+) are slow, take a long word and bite for 2 hearts.
  Every 5th wave brings a **boss** that takes a whole phrase, one word at a time.
- You get a heart back every 3rd wave. Combos multiply your score, and far-away kills score more.
- At game over you see your WPM, your accuracy and a **practice list** of words that tripped you up.
- If the keyboard closes (for example, you press Back), the game pauses.

## Project layout
| Path | What |
|---|---|
| `web/` | The game itself (HTML5 canvas + vanilla JS, no dependencies). Open `web/index.html` in any browser to play. |
| `app/` | Android wrapper: a Kotlin `WebView` activity that loads `web/` as app assets and stays above the soft keyboard. |
| `.github/workflows/android.yml` | Builds the debug APK on every push. |

## Getting the APK
- **From CI:** open the repo's *Actions* tab, pick the latest "Build Android APK" run and download the
  `type-of-the-undead-debug-apk` artifact. Unzip it, copy the `.apk` to your phone and install it
  (you'll have to allow "install unknown apps").
- **Locally:** install Android Studio (or the SDK + JDK 17), then run `./gradlew assembleDebug`.
  The APK is written to `app/build/outputs/apk/debug/`.

## Quick test in a browser
```
cd web && python3 -m http.server 8000
```
Then open `http://<your-computer-ip>:8000` on your phone.
