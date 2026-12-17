# AI Prospect Qualifier

Chrome extension that qualifies people on a **LinkedIn Sales Navigator** search you already have open. You describe the prospect you want. The extension reads the search results, asks a local API to score each person with OpenAI, and exports the people who fit as CSV.

You need a Sales Navigator account, an OpenAI API key, and this repo running on your machine. The OpenAI key stays in `api/.env` on your computer. It is not shipped in the extension.

## Screenshots

### Load the extension

![Load the extension](<docs/screenshots/Load the extension.png>)

### Side panel connected to the API

![Side panel connected to the API](<docs/screenshots/side panel connected.png>)

### Select filters on Sales Nav

Set the Lead filters for the kind of people this campaign should qualify. The extension does not choose filters for you. It only reads the search you already built.

![Select filters on Sales Nav](<docs/screenshots/Select filters on Sales Nav.png>)

### Define a campaign

![Define a campaign](<docs/screenshots/define the campaign.png>)

### Test the first 20

![Test the first 20](<docs/screenshots/Test the first 20.png>)

### Build the list

![Build the list](<docs/screenshots/Build the list.png>)

### Export

![Export](<docs/screenshots/export.png>)

## What you need

- [Node.js](https://nodejs.org/) 22 or newer
- pnpm 12 (installed below with Corepack, which ships with Node)
- Google Chrome
- A LinkedIn Sales Navigator Lead search, with filters selected for the campaign you are about to create
- An [OpenAI API key](https://platform.openai.com/api-keys)

## Install

```bash
git clone <your-repo-url>
cd personal-qualifier
corepack enable
corepack pnpm install
```

Create the local env files:

```bash
cp api/.env.example api/.env
cp extension/.env.example extension/.env
```

On Windows Command Prompt:

```bat
copy api\.env.example api\.env
copy extension\.env.example extension\.env
```

Open `api/.env` and set your key:

```bash
OPENAI_API_KEY=sk-...
PORT=8787
```

Leave `extension/.env` as:

```bash
VITE_API_BASE=http://localhost:8787
```

Do not commit `api/.env`. It is listed in `.gitignore`.

## Run

Use two terminals. Leave both running while you use the extension.

Terminal 1, API:

```bash
corepack pnpm dev:api
```

You should see `API listening on http://localhost:8787`.

Terminal 2, extension:

```bash
corepack pnpm dev:ext
```

WXT writes the extension to `extension/.output/chrome-mv3-dev` and prints that path. The folder name starts with a dot, so Finder, Explorer, and the Chrome file picker hide it until you show hidden files.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Open the hidden build folder, then choose `chrome-mv3-dev` inside it (not `.output` itself, and not `.wxt`).
5. Pin **AI Prospect Qualifier by OutreachBrain** if you want it on the toolbar.

The folder only exists after `pnpm dev:ext` has finished its first build. If you still do not see it, the file picker is hiding dot folders.

**Mac.** In the Load unpacked dialog, press `Command + Shift + .` (period). Hidden folders appear, including `.output`. The same shortcut works in Finder. You can also press `Command + Shift + G` and paste the full path:

```text
/path/to/personal-qualifier/extension/.output/chrome-mv3-dev
```

**Windows.** In the file picker, turn on **Hidden items** (View → Show → Hidden items). Or paste this path into the address bar of the dialog:

```text
C:\path\to\personal-qualifier\extension\.output\chrome-mv3-dev
```

Select the `chrome-mv3-dev` folder and confirm. Chrome needs the folder that contains `manifest.json`.

Click the extension icon. The side panel opens. The badge in the panel should say **API: Connected**. If it says **Offline**, the API terminal is not running or `extension/.env` does not point at `http://localhost:8787`.

After you pull new code, run `corepack pnpm install` again. If the extension disappears from Chrome, load the unpacked folder once more.

## Use it

1. In the same Chrome window, open Sales Navigator and start a **Lead** search. Select the filters for the campaign you will create (title, industry, headcount, geography, and the rest). Leave that results tab open. The extension reads whoever is on that search. It does not log in, set filters, or run the search for you.
2. Open the side panel.
3. **Define.** Write the campaign so it matches those filters: campaign name, the prospect you want, must-have notes, and exclusions. Optional fields: target qualified count (default 500) and minimum score (default 70). **Save** stores the campaign. **Test first 20** saves it and starts the sample.
4. **Test the first 20.** The extension works through 20 people on the filtered search. Correct any decision you disagree with. When the sample finishes, click **Continue to build**.
5. **Build.** Qualification continues until the target count is reached or the search runs out. Use **Pause**, **Resume**, and **Stop** as needed. If the panel says it could not scroll, scroll the Sales Navigator results once yourself, then click **Resume**.
6. **Export.** Click **Export CSV**. The file contains prospects that qualified and met the minimum score. The button stays disabled until at least one person is qualified.

Keep the Sales Navigator tab in front while a run is active.

## Layout

| Path | What it is |
| --- | --- |
| `extension/` | Chrome extension (WXT, React, TypeScript) |
| `api/` | Local qualification API (Hono). Calls OpenAI with the key in `api/.env` |
| `docs/PRD.md` | Product scope |

## Checks

```bash
corepack pnpm test
corepack pnpm compile
corepack pnpm build
```

`pnpm build` writes a production extension to `extension/.output/chrome-mv3`. Local use should stick with `pnpm dev:ext` and `chrome-mv3-dev`, because that build is allowed to call `http://localhost:8787`.

## If setup fails

- **`corepack enable` is denied on Windows.** Open the terminal as Administrator and run it again, or install pnpm 12.9.1 with `npm install -g pnpm@12.9.1`.
- **API: Offline.** Confirm terminal 1 is still running and `api/.env` has `OPENAI_API_KEY`. Open `http://localhost:8787/health` in the browser. You should get `{"ok":true,...}`.
- **`OPENAI_API_KEY not configured`.** The key in `api/.env` is missing or the API was started before you saved the file. Restart `pnpm dev:api`.
- **`.output` is not in the file picker.** It is a hidden folder. On Mac press `Command + Shift + .` in the dialog. On Windows turn on **Hidden items**. Or paste the full path to `extension/.output/chrome-mv3-dev` into the dialog. The folder is created only after `pnpm dev:ext` prints that it is ready.
- **No prospects extracted.** The active tab must be a Sales Navigator people search with results visible, in the same Chrome profile where the extension is installed.
