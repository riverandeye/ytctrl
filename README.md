# ytctrl

A Chrome extension and userscript that turn YouTube into a study tool.

While study mode is on, only channels on a learning allowlist stay visible. The allowlist lives in this repository, and anyone can add a channel with a pull request.

## What study mode does

- Search results, recommendations, playlists and channel pages show only videos from allowed channels.
- Opening a video from any other channel shows a block screen and pauses the video.
- The home page shows one row of the latest videos for each topic you turned on, instead of YouTube's recommendations.
- Shorts are hidden completely.
- You can allow a channel only for yourself from the block screen.
- Topics only choose the rows on the home page. Turning a topic off hides its row and blocks nothing.
- You can create your own topics in the popup and add channels to them by handle or channel URL.

## Install on desktop Chrome

The extension is not on the Chrome Web Store yet.

1. Clone or download this repository.
2. Open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the repository folder.

The lists are bundled with the extension. They are also refreshed from this repository once a day, so new channels arrive without a reinstall.

## Install on iPhone

Chrome on iPhone cannot run extensions. Safari can run the same filter as a userscript.

1. Install the free [Userscripts](https://apps.apple.com/app/userscripts/id1463298887) app from the App Store.
2. Open the Userscripts app and choose a folder for your scripts.
3. Open **Settings > Apps > Safari > Extensions > Userscripts**, turn it on, and allow it on `youtube.com`.
4. Open this link in Safari.

   <https://raw.githubusercontent.com/riverandeye/ytctrl/main/dist/ytctrl.user.js>

5. Tap the extensions button in the address bar, tap **Userscripts**, and install the script.
6. Open <https://m.youtube.com> in Safari. If the YouTube app opens instead, long-press the link and choose **Open in New Tab**.

A green button in the lower left corner opens the settings. Study mode, topics and your personal channels are there.

The userscript also works in other userscript managers, such as Violentmonkey or Tampermonkey on desktop browsers.

The userscript has been tested on the mobile and desktop YouTube sites in Chrome. It has not been tested on a real iPhone yet, so please report what you see.

## The allowlist and the topics

The shared data has two separate files under [`lists/`](lists).

| File | What it holds | What it decides |
| --- | --- | --- |
| [`lists/allowlist.json`](lists/allowlist.json) | Every allowed channel, as one flat list. | Which channels are visible in study mode. |
| [`lists/topics.json`](lists/topics.json) | Topics. Each topic is a list of handles from the allowlist. | Which rows the home page shows. |

A channel can be in several topics, or in none. A topic can only name channels that are on the allowlist.

Your own data follows the same split. Your personal channels extend the allowlist, and your own topics group channels for the home page.

To add a channel or a topic, see [CONTRIBUTING.md](CONTRIBUTING.md).

## How it works

- `src/inject.js` runs in the page and reads the data YouTube loads. It maps each video to its channel, because many video tiles do not link to their channel.
- `src/content.js` marks the tiles of allowed channels. Every other tile stays hidden by `src/content.css`. A tile whose channel cannot be identified stays hidden too.
- `src/background.js` keeps the lists in extension storage and refreshes them from GitHub.
- `scripts/build-userscript.mjs` packs the same files into `dist/ytctrl.user.js`. Only the storage layer differs. The extension uses `src/platform-extension.js`, and the userscript uses `src/platform-userscript.js` and `src/panel.js`.

The extension downloads the lists from this repository. Every other request goes to YouTube itself, to read channel feeds for the home page and to look up a channel you add. It collects no data.

## Known limits

- YouTube changes its page structure often. When a tile type is missed, please open an issue.
- The extension covers `www.youtube.com`. The userscript also covers `m.youtube.com`. YouTube Music and the YouTube app are not covered.
- On `m.youtube.com` the home page shows only a short message. The latest-videos feed is available on `www.youtube.com`.
- The userscript keeps its settings in the browser storage of the YouTube site, so `www.youtube.com` and `m.youtube.com` have separate settings.
- A search with few allowed results can keep loading more results for a while.

## Development

There is no build step. Edit the files and reload the extension in `chrome://extensions`.

```bash
node scripts/validate.mjs
```

This checks every list file. The same check runs on each pull request.

```bash
node scripts/build-userscript.mjs
```

This rebuilds the userscript for local testing. You do not need to commit `dist/`. A workflow rebuilds it on `main` after every merge.

## License

[MIT](LICENSE)
