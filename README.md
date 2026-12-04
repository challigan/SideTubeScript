# SideTubeScript

A Tampermonkey userscript that moves YouTube's comments (and chapters) into the sidebar beside the video, so you can read them while you watch instead of scrolling down under the player.

Script: [`youtube-comments-sidebar.user.js`](youtube-comments-sidebar.user.js), currently version 2.11.

![A YouTube video with the Comments tab selected: the comments fill the sidebar to the right of the player, and Videos / Comments tabs sit in the top bar beside Create](docs/screenshot.webp)

*The Comments tab open. The comments sit beside the player and scroll on their own. The Comments button beside the bell does the same as the one in the top bar. This video has no chapters, so the Chapters tabs are hidden.*

## Features

- **Videos / Comments / Chapters tabs** in the YouTube top bar, just left of the Create button. They choose what the right-hand sidebar shows:
  - **Videos**: YouTube's normal recommended videos.
  - **Comments**: the video's comment section, moved into the sidebar.
  - **Chapters**: YouTube's own chapters panel, filling the sidebar. This tab only appears when the video has chapters, written by the uploader or generated automatically.
- **Shortcut buttons beside the Subscribe button**: Comments and Chapters copies sized to match the subscribe/bell button. Click the active one again to go back to Videos.
- **The sidebar stays beside the player**: it is sticky under the top bar and scrolls on its own, so the page itself doesn't move.
- **The player fits the window**: it is sized so the collapsed description ends just above the bottom of the window, so title, channel row and description are visible without scrolling.
- **No page scrolling unless you need it**: while the description is collapsed the page is locked at the top with no scrollbar. Expand the description ("…more") and the page scrolls normally. If the window is very short, scrolling stays on so nothing is unreachable.
- **Alt+C** cycles Videos → Comments → Chapters (it skips Chapters when there are none, and is ignored while you are typing).
- **Remembers your choice** across videos and visits (saved in `localStorage` under `ytcs-mode`).
- **Steps aside** in theater (cinema) mode, fullscreen and narrow single-column layouts. The comments go back under the video where YouTube put them.

## Installation

1. Install the [Tampermonkey](https://www.tampermonkey.net/) extension for your browser.
2. Open the raw script: <https://raw.githubusercontent.com/challigan/SideTubeScript/main/youtube-comments-sidebar.user.js>
   Tampermonkey recognises the `.user.js` file and offers to install it. Click **Install**.

   Or install by hand: download the script from the latest [release](https://github.com/challigan/SideTubeScript/releases/latest), then in the Tampermonkey dashboard → **Create a new script**, replace the template with its contents, and save.
3. Open or reload any YouTube video.

The script runs on `https://www.youtube.com/*` and needs no special permissions (`@grant none`).

### Updates

The script header points `@updateURL` and `@downloadURL` at the copy on the `main` branch, so Tampermonkey picks up new versions on its own when it runs its periodic update check. To check straight away: Tampermonkey dashboard → **Installed userscripts** → **Check for userscript updates** (or the script's own "last updated" link).

If you installed a version from before 2.10 by pasting it in, it has no update URL. Install once from the raw link above to switch to automatic updates; Tampermonkey replaces the old copy because the name and namespace match.

## Development notes

Things to keep in mind when changing the script:

- **Trusted Types**: YouTube enforces Trusted Types, so assigning to `innerHTML` throws. Build every element with DOM APIs (`createElement`, `textContent`, `append`).
- **Single-page app**: YouTube changes video without reloading the page. The script calls `ensure()` on `yt-navigate-finish`, on window resize, and every second as a safety net. `ensure()` must be idempotent: it checks what is already in place and only changes what differs.
- **Nothing is cloned**: the real `ytd-comments#comments` element is moved into the sidebar and moved back to its original spot when the script steps aside, so YouTube's own loading, sorting and replies keep working.
- **Chapters** come from YouTube's engagement panels (`engagement-panel-macro-markers-description-chapters` and `engagement-panel-macro-markers-auto-chapters`). The panel element can linger from the previous video, so availability is checked by counting chapter segments in the progress bar (`.ytp-chapter-hover-container`).
- **State lives on `<html>` classes**: `ytcs-watch` (script active), `ytcs-comments` / `ytcs-chapters` (current tab), `ytcs-fit` (player width cap applied), `ytcs-noscroll` (page scroll locked). Most of the layout is CSS keyed on these.
- **Light and dark theme**: YouTube puts a `dark` attribute on `<html>` in dark theme. Its old `--yt-spec-*` colour variables are no longer defined, so the tab colours are set for each theme at the top of the CSS (`--ytcs-tab-*`), copied from YouTube's own grey buttons and Subscribe button. Check both themes after changing anything visible.
- **Selectors break**: YouTube renames elements and attributes from time to time. When something stops working, first check that the selectors in `ensure()`, `findChaptersPanel()`, `alignActionTabs()`, `fitPlayer()` and `descriptionExpanded()` still match the page.
- **Versioning**: bump `@version` in the header with every change. Tampermonkey only installs an update when the version on `main` is higher than the installed one, so a change merged without a bump never reaches anyone. Versions compare part by part as numbers, so 2.10 is newer than 2.9.
- **Releasing**: users update from `main`, so anything merged there ships. Do work on a branch and merge to `main` when it's ready.

## Releasing a new version

1. Bump `@version` in the script header.
2. Add a `## <version>` section at the top of [`CHANGELOG.md`](CHANGELOG.md) saying what changed.
3. Merge to `main`.

The [Release workflow](.github/workflows/release.yml) then tags the commit `v<version>` and publishes a GitHub release with the script attached and the changelog section as its notes. Pushes that don't change the version are skipped, so a release is only made once per version. To rerun it by hand: **Actions** → **Release** → **Run workflow**.

## Testing a change

1. Paste the edited script into Tampermonkey (or reinstall from the raw URL) and reload YouTube.
2. Check a video with chapters and one without (the Chapters tab should show and hide).
3. Switch tabs with the top-bar buttons, the buttons by Subscribe and Alt+C.
4. Click to another video and confirm the sidebar resets to the top and your tab choice persists.
5. Toggle theater mode, fullscreen and a narrow window: the script should step aside and put the comments back under the video, then return when you leave those modes.
6. Expand and collapse the description and confirm page scrolling turns on and off.
