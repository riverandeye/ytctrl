# Contributing

The most useful contribution is a good channel. Code fixes are welcome too.

## Which channels belong on the list

A channel fits when all of these are true.

- Its main purpose is to teach. Lectures, courses, tutorials and explainers are good examples.
- Most of its videos are about learning, not only a few of them.
- It is not mainly entertainment, news, reaction, gaming or vlog content.
- It does not mainly sell a product or a paid course.

When you are not sure, open the pull request anyway and explain why the channel helps people study.

## Add a channel

You need Node.js 22 or later.

1. Fork the repository and create a branch.
2. Run the helper with the channel handle.

   ```bash
   node scripts/add-channel.mjs @freecodecamp --topic programming --note "Full-length programming courses"
   ```

   The helper looks up the channel ID and name on youtube.com and inserts the entry in sorted order. `--topic`, `--lang` and `--note` are optional, and `--topic` can be given more than once.

3. Check the lists.

   ```bash
   node scripts/validate.mjs
   ```

4. Open a pull request. Put the channel link and one sentence about what it teaches in the description.

One pull request can add several channels.

## How the two files work

`lists/allowlist.json` is the allowlist. A channel is allowed when it is in this file, and for no other reason.

```json
{
  "handle": "@3blue1brown",
  "id": "UCYO_jab_esuFRV4b17AJtAw",
  "name": "3Blue1Brown",
  "note": "Visual explanations of math"
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `handle` | yes | The handle from the channel URL, with `@`. |
| `id` | yes | The channel ID. It starts with `UC` and has 24 characters. |
| `name` | yes | The channel name as YouTube shows it. |
| `lang` | no | The language the channel speaks, as a code like `ko` or `es`. Leave it out for English. Home rows show channels in English and in the browser's language. |
| `note` | no | One short line about what the channel teaches. |

To find the channel ID by hand, open the channel page, click **more** in the description, then **Share channel**, then **Copy channel ID**.

`lists/topics.json` groups allowed channels for the home page. It does not allow or block anything.

```json
{
  "id": "math-science",
  "title": { "en": "Math and science", "ko": "수학·과학" },
  "channels": ["@3blue1brown", "@numberphile"]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | Lowercase words joined by `-`. |
| `title` | yes | The row title. `en` is required, other languages are optional. |
| `channels` | yes | Handles from `allowlist.json`. |

Both files are sorted by handle, ignoring case. `node scripts/validate.mjs --fix` sorts and formats them for you.

## Add a topic

1. Add the topic to `lists/topics.json` with an `id`, an English title and at least one channel.
2. Every channel of the topic must already be in `lists/allowlist.json`.

The order of the topics in the file is the order of the rows on the home page.

## Remove a channel

Open a pull request that deletes the entry, and explain why the channel no longer fits.

## Code changes

There is no build step. Load the folder in `chrome://extensions` with **Load unpacked** and reload after each edit.

The userscript is built from the same files. Do not edit `dist/ytctrl.user.js` by hand and do not include it in a pull request. A workflow rebuilds it on `main`.

Please keep changes small and describe how you tested them on YouTube.
