# Changelog

Each `## <version>` section becomes the notes of that version's GitHub release. Add one whenever you bump `@version`.

## 2.11

- Fixed the tabs in YouTube's light theme. Unselected tabs were white on white and almost invisible. The tabs now look like YouTube's own buttons in both themes: grey when unselected, and black (light theme) or white (dark theme) when selected.

## 2.10

First release from this repository.

- Added `@updateURL` and `@downloadURL`, so Tampermonkey updates the script from this repo on its own. If you installed an earlier version by pasting it in, install once from the link above to switch to automatic updates.

What the script does:

- **Videos / Comments / Chapters** tabs in the top bar choose what the sidebar shows. Chapters only appears when the video has chapters.
- Comments / Chapters buttons beside Subscribe. Click the active one again to go back to Videos.
- The sidebar stays beside the player and scrolls on its own.
- The player is sized so the title and collapsed description fit in the window. The page only scrolls once the description is expanded.
- **Alt+C** cycles through the tabs. Your choice is remembered.
- The script steps aside in theater mode, fullscreen and narrow windows.
