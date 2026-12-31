# Companions, actions and plugins

[Home](../../README.md) · [简体中文](companion.md)

Choose Classic, Gestures or Custom in **System Settings → Actions** to see a live preview. See [Work and idle actions](../actions/guide.en.md).

## Choose a companion and outfit

- **Desktop companion.** Drag, snap, resize, or flip the character. Transparent areas let clicks pass through. Import a custom character image or tap your selected companion to interact. In **System Settings**, find **Snap to edges** under **Appearance** and **Show bubble on click** under **Bubble**. Set **Bubble size** to match the companion (default) or choose 100%, 125%, or 150% of the standard size. Text, thought dots, and plugin buttons scale together. Turning off **Show bubble on click** also hides task and quota alert bubbles. Changing either switch applies it to all instances, including those you open later.
- **Switch companions.** A fresh install includes DragonGirl. Add Maro, Kokkoro or Kanna under **Plugins**, then switch in **Companion Setup**, the context menu or the tray. Upgrading restores your active companion. Offline, DragonGirl appears until the next successful retry. [Custom character packs](../plugins/characters.en.md) can start with a single idle image and optionally add outfits, dialogue and interactions.
- **Appearance and outfits.** DragonGirl's six hairstyles work with the GPT white outfit, Halloween and Christmas costumes, Year of the Sheep outfits, and the Plump Fish costume. Hairstyles, outfits, and eye colors save independently and sync to the desktop. The fish hood and the two sheep hats show both horns. The Pine Green Plaid and Midnight Duffle hoods tuck them in. Kokkoro's original accessories can be expanded in Companion Setup.
- In **Companion Setup**, choose a character and click **Art style** in the middle of the left column. Pick a style below the portrait. All six styles work with DragonGirl’s 10 outfits and six hairstyles, Maro’s three outfits, Kokkoro’s original outfit, and Kanna’s four outfits. Each character remembers their style through outfit changes, hairstyle changes, and restarts. The GPT white outfit below shows Original (default), Colored pencil, Layered cardstock, Fluffy wool felt, Fine-knit appliqué, and Cloisonné enamel, in reading order.

[DragonGirl with loose hair in all six white outfit art styles](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/assets/readme/white-outfit-art-styles.webp)

- **Maro.** Maro blinks, follows the pointer, smiles with closed eyes on clicks and task completion, and wears a bandage on task failure. Her five-second hair-brushing animation uses 30 transparent frames at 1254 × 1254. Preview it from **Actions → Brush hair**. The original outfit, caramel cardigan, and red bean bun hoodie follow every expression and animation.
- **Kokkoro.** Her transparent portrait sways gently and leans after her gaze follows the pointer. She smiles and nods when the main task finishes and opens her eyes wide if it fails. Both expressions are available in the **Actions** menu.
- **Kanna.** Her tilted portrait follows the pointer with her eyes and body. Her blue eyes brighten on a tap or main-task completion, and tears appear when it fails. Companion Setup shows her horns, eyes, and hair beads. She has her original outfit, school uniform, sports uniform, and festival hydrangea yukata. All outfits share the original linework and expressions.
- **DragonGirl animation rate.** In System Settings → Appearance, Auto runs gaze and hair movement at up to 60 fps and idle breathing at up to 30 fps. Match the display refresh rate for full-speed motion, or use Power saver for a 30 fps limit. Clicks, drags, blinks, and expressions keep their usual timing.
- **Auto-facing, gaze, and blinking.** The companion faces inward after a drag or as the followed window moves across the screen. Flipping takes about 0.3 seconds or happens instantly with **Motion feedback** off. Manual flip is available. Built-in companions pause blinking while hidden or dragged. Adjust **Auto-facing**, **Eye tracking**, **Natural blinking**, and **Motion feedback** separately in **System Settings → Appearance**. These settings control companion animations even when the operating system requests reduced motion. Dashboard and bubble transitions still follow the system preference.

## Desktop interactions and window following

- **Idle loops.** In **System Settings → Actions**, enable **Cycle expressions** or **Cycle actions**. Both are off by default. Choose an interval of three to six natural blinks or enable random playback. Motion feedback and natural blinking must be enabled. Loops pause while DragonGirl is hidden or being dragged.

[Compare the six expressions before and after the change](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/assets/readme/white-action-eyes-comparison.webp). The columns show the same animation time, first during the transition and then during the hold.

- **Completion and failure expressions.** Tapping DragonGirl or finishing a main task adds soft stars to her purple irises and a small bounce for about two seconds. A failed main task makes her lower her eyelids and shed a tear before recovering in about six seconds. Canceling a task, a failed subagent, or a quota query error does not trigger the sad expression. **Expressions and actions** controls these reactions.
- **Action previews and Prayer Coding.** Preview heart eyes, spiral eyes, omurice, glowing, crying, praying, or a stunned expression from **Expressions** or **Actions**. Maro can preview completion, failure, and hair brushing. Action previews use **Expressions and actions**, and hair brushing also uses **Motion feedback**. Choose **Prayer coding** from DragonGirl's menu to see a prayer build in the bubble and a ripple travel across the current Codex window. Click the companion or bubble to stop reading.
- **Window following.** DragonGirl tracks the current Codex window's position and stacking order. You can enable a companion per running instance. She stays visible where the window is exposed and hides when it is minimized. File dialogs on macOS and modal dialogs that block their parent on Windows temporarily hide the companion and bubble. Follow positions save per account. **Return to lower-right corner** resets the current account's follow position, while standalone desktop mode remembers its own position.

## Manage plugins

Check for updates or import a ZIP at the top of **Plugins**. Under **Available**, select a maintainer and a type together, such as **Third-party** and **Characters**. Click a selected filter to clear it, or select **All**. Filters leave installed plugins untouched. Tools such as water reminders remain visible under All or a maintainer filter.

In both **Installed** and **Available**, Dragon Home, DragonGirl Match 3 and Water break appear first, in that order. Only third-party cards display the author. See the [credits](credits.en.md) for the artists behind Dafeiyu and Jiqimao.

Plugins installed through the official catalog can update automatically. Update a local third-party ZIP by importing the new version.

- **Hatsune Miku** is an unofficial fan-made companion by wuchenovo. Find the optional offline pack under **Available** by selecting **Third-party** and **Characters**. After installation, choose from 14 looks across 5 series in **Companion Setup**. If you already imported the same ZIP, you can keep using it.

- **Dragon Home** is an optional 3D plugin. Install and enable it under **Plugins**, then open it from the sidebar. Furnish a three-floor apartment, host neighbors and take the elevator down to explore town. Layouts and progress stay on your device. WebGL 2 is required and hardware acceleration is recommended. Leaving the room closes its scene. The desktop companion runs without loading the 3D engine.
- Install **Dafeiyu** and **Jiqimao** individually under **Plugins**. Choose a companion and one of six art styles in **Companion Setup**. The selected category stays open as you change outfits.

- **Plugins** let you install official add-ons in one click or import community ZIP files. Catalog plugins update automatically when compatible versions are available. They work offline and keep their previous version if an update fails. Install Water break under Plugins, set hours and serving size, then log drinks from the thought bubble above the companion or from its menu. Plugin reminders can appear alongside system bubbles. When they overlap, the first bubble stays in front. Click the exposed part of the other bubble to bring it forward. Even if you click a button, it takes a second click to log a drink. History lets you review estimated intake, edit entry times and amounts, delete entries, and add missing drinks. Disabling keeps your data. When uninstalling, choose whether to keep it for a future install or delete it permanently.
- **DragonGirl Match 3** is an optional official plugin. Install it from **Plugins** and choose **Start game** on its card. Drag or select adjacent gems on the 8×8 board and use power-ups to clear levels offline. Your game saves automatically when you play. Replaying a level keeps your level number and total score. With Boss mode enabled, press `Esc` to hide the board and mute game sounds. Press it again to resume.
  - Each new piece on a starting board, replay, or refill has a 5% chance of one ice layer, 3% of two layers, and 3% of being a power-up. The rest are ordinary gems. Frozen gems can fall but cannot swap. A color match or power-up breaks one layer per round. Breaking the last layer also clears the gem.

## Create a plugin

- **Create a plugin** with the [single-image character](../../examples/plugins/character), [reminder](../../examples/plugins/eye-break) or [interactive focus list](../../examples/plugins/focus), [format reference](../plugins/README.en.md) and [AI authoring guide](../plugins/AI.en.md). Plugins use declared rules and local media. The app does not execute third-party scripts.

Format 3 packs can opt into [body motion](../plugins/characters.en.md) by specifying an eye midpoint per portrait. Older packs keep their current behavior.
