---
title: captions_ by anace.dev
description: AI meeting notes for Google Meet & Teams. Summaries, decisions and action items from OpenAI, Claude, Gemini or Ollama. No bot in the call.
lang: en
---

<img src="images/icon-128.png" alt="" width="64" height="64">

# captions_
**by anace.dev**

**AI meeting notes for Google Meet and Microsoft Teams, by the AI you choose.** When the call ends, you get a summary, the decisions made and the action items, written by OpenAI, Claude, Gemini or a private model on your own computer with Ollama. It works from the on-screen captions, with **no bot in the call** and **no audio recording**.

[**View on GitHub**](https://github.com/anace-dev/captions) · [Download a release](https://github.com/anace-dev/captions/releases) · [Report an issue](https://github.com/anace-dev/captions/issues) · [Português](index.pt-BR.md)

![Live transcript in a side panel during a Google Meet call](images/en/1-live-widget.png)

---

## What it is

Captions is a browser extension for Chrome and Edge. It reads the captions that Google Meet and Microsoft Teams already show you and turns them into a clean, searchable transcript. It records who said what and when.

There is no bot joining the meeting, no audio capture and no Captions server. Everything is saved in your own browser. Transcripts only leave your computer when you ask: to your AI provider (with your own key) or to your own Google Drive.

## Who it's for

- **People in back-to-back meetings** who need a record of what was decided without taking notes.
- **Consultants and agencies** with many clients. Recurring meetings can be filed automatically into each client's Drive folder.
- **Product, engineering and project leads** who want decisions and action items out of every sync, review and daily.
- **Teams where a bot is not welcome**: clients, interviews, sensitive conversations. Other participants see nothing new in the call.
- **Privacy-conscious users and companies** who don't want meeting content stored on a third-party transcription service.

Not a fit if you need audio recordings, meetings on desktop apps (it works in the browser versions of Meet and Teams), or platforms other than Meet and Teams.

## Key features

### During the meeting
- **Live transcript** in a floating panel, with speakers and timestamps.
- **One-click marks** for important moments: Action, Decision or Question.
- **Participation view**: who is talking and how much.
- **Ask the AI** for a summary so far, or ask questions about what was said.

### After the meeting: Captions Studio
- **Every meeting in one place**, grouped by day and searchable.
- **Executive summary, decisions and action items**, generated automatically when the call ends (optional).
- **Chat with the transcript**: "What did we decide about the launch date?"
- **Filter** the transcript by speaker or by your marks.
- **Export** to Markdown, plain text or JSON.

### Google Drive backup (optional)
- Upload to **your own Google Drive**, automatically or on demand.
- **Project folders**: `My Drive / Captions / <Project> / <Date> / meeting.md`.
- **Rules for recurring meetings**: e.g. every meeting with `[Acme]` in the title goes to the *Acme* folder and is uploaded automatically.
- Uses the limited `drive.file` scope: Captions can only see the files it creates.

### Bring your own AI
OpenAI, Anthropic Claude, Google Gemini, a local **Ollama** model, or any OpenAI-compatible endpoint. Requests go straight from your browser to the provider; you choose the model and the answer language.

### Languages
Interface in **English** and **Portuguese (Brazil)**. Transcription works in any language the meeting platform can caption.

## Screenshots

**Summary, decisions and action items**
![Meeting summary with decisions and action items](images/en/2-summary.png)

**Searchable transcript, filtered by speaker or by your marks**
![Transcript with filters by speaker and marks](images/en/3-transcript.png)

**Every meeting in one place**
![Overview of all meetings](images/en/4-overview.png)

**Google Drive folders and rules for recurring meetings**
![Google Drive settings with project folders and rules](images/en/5-drive-rules.png)

*Screenshots use fictional demo data.*

## How it works

1. **Install** the extension.
2. **Join** a Google Meet or Microsoft Teams meeting in the browser and **turn on captions**.
3. Captions starts the transcript on its own. Mark key moments if you want.
4. When the meeting ends, open **Captions Studio** to review the summary, chat with the transcript, export it or send it to Drive.

## Privacy

| | |
| :--- | :--- |
| Bot in the call | No |
| Audio recording | No (captions only) |
| Captions server | None. No account, no analytics |
| Where transcripts live | Your browser (IndexedDB) |
| What leaves your computer | Only what you send to your AI provider or your Google Drive |
| Uninstall | Deletes the local data |

AI keys and the Drive token are stored locally in your browser profile, in plain text. Use a profile you trust.

## Install

- **Chrome Web Store / Edge Add-ons:** coming soon.
- **From a release:** download the `.zip` from [Releases](https://github.com/anace-dev/captions/releases) and unzip it. Open `chrome://extensions`, turn on *Developer mode*, then click *Load unpacked* and pick the folder.
- **From source:** see the [README](https://github.com/anace-dev/captions#readme) and the [developer guide](https://github.com/anace-dev/captions/blob/main/docs/DESENVOLVIMENTO.md) (Portuguese).

```bash
git clone https://github.com/anace-dev/captions.git
cd captions
npm install
npm run build   # load the dist/ folder as an unpacked extension
```

## Links

- Source code: [github.com/anace-dev/captions](https://github.com/anace-dev/captions)
- Releases: [github.com/anace-dev/captions/releases](https://github.com/anace-dev/captions/releases)
- Issues and feature requests: [github.com/anace-dev/captions/issues](https://github.com/anace-dev/captions/issues)
- Developer guide: [docs/DESENVOLVIMENTO.md](https://github.com/anace-dev/captions/blob/main/docs/DESENVOLVIMENTO.md)
- More tools: [anace.dev](https://anace.dev)

---

<sub>Captions is not affiliated with Google or Microsoft. Google Meet and Google Drive are trademarks of Google LLC; Microsoft Teams is a trademark of Microsoft Corporation.</sub>
