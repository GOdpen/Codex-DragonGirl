# Installation and first use

[Home](../../README.md) · [简体中文](install.md)

## Download and install

Open [Releases](https://github.com/InhamiRei/Codex-DragonGirl/releases/latest), expand **Assets**, and pick the file for your system. The release apps include their runtime.

| System | File | Installation |
| --- | --- | --- |
| Windows 10 / 11, Intel or AMD 64-bit | `Codex-DragonGirl-<version>-Windows-x64-Setup.exe` | Run the per-user installer. Future updates can restart the app to install. |
| Windows portable, same architecture | `Codex-DragonGirl-<version>-Windows-x64.zip` | Extract the whole folder and open `DragonGirl.exe`. |
| macOS 15+, Apple Silicon | `Codex-DragonGirl-<version>-macOS-arm64.dmg` | Drag **Codex 龙娘.app** to Applications. |
| macOS ZIP, same architecture | `Codex-DragonGirl-<version>-macOS-arm64.zip` | Extract the app, then open it or move it to Applications. |
| Linux, Intel or AMD 64-bit, X11 or XWayland | `Codex-DragonGirl-<version>-Linux-x64.deb` | Use `apt` on Ubuntu or Debian. |
| Linux portable, same architecture | `Codex-DragonGirl-<version>-Linux-x64.AppImage` | Mark it executable and open it. |

Keep the full portable Windows folder so its runtime files stay beside the executable. Packages currently target Windows x64, Linux x64, and Apple Silicon macOS. The release uses ad-hoc signing on macOS and has no Apple Developer ID notarization. Download from the project's Releases page and check the package against the SHA-256 digest shown by GitHub. On first launch, macOS may ask you to allow the app in **System Settings → Privacy & Security**.

### Linux command-line installation

Run one of these from the download directory. Substitute the version you downloaded.

```sh
# Ubuntu / Debian
sudo apt install ./Codex-DragonGirl-1.9.12-Linux-x64.deb

# Portable AppImage
chmod +x ./Codex-DragonGirl-1.9.12-Linux-x64.AppImage
./Codex-DragonGirl-1.9.12-Linux-x64.AppImage
```

Linux supports standalone desktop mode, character interactions, quota bubbles, local usage, and task alerts. Quota checks use an installed Codex CLI that is already signed in. On Wayland, run the app through XWayland. Window following is available on Windows and macOS. Tray availability depends on your desktop environment, and launching the app again opens the existing manager.

### Updating

In-app updates are available from **v1.7.0**. The app checks GitHub at launch, every six hours while running, and when you open the manager if the last check is over 15 minutes old. A temporary network error triggers a retry after about five minutes. Choose **Update** beside the version number to read the notes and download. The app verifies SHA-256 after download, even if the manager is closed.

- **macOS.** When the download finishes, choose **Open installer**, quit DragonGirl, and replace the app in Applications.
- **Windows installer.** Choose **Restart and update**. The app saves its data, exits, and reopens when installation finishes.
- **Windows portable.** Choose **Download installer** to switch to the installed version, or get the ZIP from the GitHub release page to keep a portable copy.
- **Linux.** Open the release page, quit DragonGirl, and install the new Debian package or replace the AppImage.

If you are on v1.6.7 or older, first install v1.7.0 manually. Upgrades reuse the settings and ledger in your user data folder.

## First use

1. Install and sign in to **Codex**. DragonGirl reads existing local instances. If Windows cannot find the bundled CLI, install the official Codex CLI and restart DragonGirl.
2. Open DragonGirl. The manager lists detected accounts and folders. The first ledger scan can take a few minutes. Quota retrieval runs separately.
3. In **System Settings → Appearance**, choose a window-following or standalone desktop mode. Right-click the character to reset its position, resize it, or open the manager.
4. In **System Settings → Sound**, choose sounds for press, release, and alerts. To import a clip, open **Sound library → Import sound**, select a region on the waveform or enter start and end times, preview it, and save.
5. Tap the character to cycle between usage, dialogue, and closing the bubble. Click the tray or menu-bar icon for Account Overview, Usage Ledger, and System Settings.

Choose **Light**, **Dark**, or **Follow system** in **System Settings → Appearance → Interface theme**. The management window previews the choice immediately. Save to use it the next time you open the window.

Show or hide DragonGirl with `⌘⌥⇧D` on macOS or `Ctrl+Alt+Shift+D` on Windows. The context menu offers the same control.

### Automatic startup

Open **System Settings → Appearance → Startup mode**. New installations start manually by default. Upgrades keep the existing choice.

| Mode | Behavior |
| --- | --- |
| Start manually | Open DragonGirl when needed. The manager opens with it. |
| Start at login | DragonGirl opens quietly at desktop login. Open the manager from the tray or menu bar. |
| Start with Codex | A helper waits for Codex after login. In follow mode, an automatically started DragonGirl saves and exits when all Codex or ChatGPT hosts quit. |

Minimizing a followed window hides the character until the window is restored. Quitting DragonGirl pauses automatic relaunch for the current batch of Codex instances. Opening it manually resumes use immediately. Opening the manager manually or using standalone desktop mode lets you continue using the ledger after the host closes.

Windows and macOS include the helper. Save **Start manually** to remove the login item before uninstalling. After updating or moving the app, open it once to refresh the startup path. Keep the app in Applications on macOS and the complete extracted folder on Windows.

Linux uses a per-user XDG autostart entry. **Start with Codex** waits for the same user to start Codex CLI or the official ChatGPT desktop app. Open a moved AppImage once to update its login entry. If the helper shows as disconnected, save **Start manually** and re-enable automatic startup. Check that your system allows DragonGirl to start at login.

On Windows, following targets Codex and ChatGPT desktop windows run by the same system user. If the app cannot see a protected window or a process run by another user, use standalone desktop mode and add the data folder manually. WSL accounts and Linux windows use their own environments.

## Interface languages

By default, DragonGirl follows the system language at startup. It matches Simplified or Traditional Chinese, Japanese, and Korean, and uses English for other system languages. To set a language manually, open **System Settings → Appearance**, select an **Interface language**, and save. Your choice applies to the interface, Changelog, companion menus, and bubbles. The available languages are Simplified Chinese, English, Traditional Chinese for Hong Kong and Taiwan, Japanese, and Korean.

Each JSON file in `locales/` provides one language. Use its standard language tag as the filename, such as `ja-JP.json`. Set the display `name` and translate `messages`, `releases`, and `dialogues`. Keep keys and placeholders such as `{name}`. The new language appears after restarting the app. Missing entries fall back to Simplified Chinese.

Next steps · [Companions and plugins](companion.en.md) · [Usage, alerts and auto-resume](usage.en.md)
