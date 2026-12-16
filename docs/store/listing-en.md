# Chrome Web Store listing — English (primary)

Paste these fields into the Chrome Web Store Developer Dashboard → *Store listing*.
English is the default language of the listing; the Portuguese version is in
[listing-pt-BR.md](listing-pt-BR.md) (add it under *Store listing → Language: Portuguese (Brazil)*).

---

## Package title (Item name)

> Comes from `public/_locales/en/messages.json` → `extName` (max 75 chars). The dashboard reads it from the package.

```
captions_ AI Meeting Notes for Meet & Teams
```

## Package summary (Short description)

> Comes from `extDescription` (max 132 chars).

```
Your AI, your meeting notes. Transcribe Meet & Teams with no bot, then get summaries and action items from OpenAI, Claude or Gemini.
```

## Description

Paste the content of [`description-en.txt`](description-en.txt) as-is (~8.4k of the 16,000 characters allowed). It opens with the AI pitch and includes the website and GitHub links. The store shows plain text only, so the file uses capitals and ━ lines as headings.

## Category and language

- **Category:** Productivity → Tools (or "Workflow & Planning")
- **Language:** English (default). Add Portuguese (Brazil) as an extra listing language.

## Graphic assets

| Field | Size | File |
|---|---|---|
| Store icon | 128×128 | `src/assets/icons/icon-128.png` |
| Screenshot 1 — live panel in a call | 1280×800 | `store/images/en/1-live-widget.png` |
| Screenshot 2 — summary, decisions, actions | 1280×800 | `store/images/en/2-summary.png` |
| Screenshot 3 — searchable transcript | 1280×800 | `store/images/en/3-transcript.png` |
| Screenshot 4 — overview of all meetings | 1280×800 | `store/images/en/4-overview.png` |
| Screenshot 5 — Drive folders and rules | 1280×800 | `store/images/en/5-drive-rules.png` |
| Small promo tile | 440×280 | `store/images/en/promo-small-440x280.png` |
| Marquee promo tile (optional) | 1400×560 | `store/images/en/promo-marquee-1400x560.png` |

All screenshots use fictional demo data. Regenerate with `npm run store:shots` (English) or `npm run store:shots -- pt-BR`.

Suggested screenshot captions (the dashboard doesn't show captions, but they help for the website / promo):
1. Live transcript in a side panel — no bot in the call.
2. Summary, decisions and action items from your own AI.
3. Search and filter the transcript by speaker or by your marks.
4. Every meeting in one place, saved in your browser.
5. Send to Google Drive, organized by project, with rules for recurring meetings.

## Privacy practices tab

**Single purpose**

```
Transcribe Google Meet and Microsoft Teams meetings from the on-screen captions and let the user review, summarize and export those transcripts.
```

**Permission justifications**

| Permission | Justification |
|---|---|
| `storage` | Saves the user's settings and the state of the current capture. |
| `unlimitedStorage` | Transcripts are kept locally in IndexedDB; long meeting histories can exceed the default quota. |
| `downloads` | Exports a transcript as a Markdown, text or JSON file when the user asks (or automatically if the user enables it). |
| `identity` | Signs the user in to Google to upload transcripts to their own Google Drive (drive.file scope), only if they turn Drive on. |
| Host `meet.google.com`, `teams.microsoft.com`, `*.teams.microsoft.com`, `teams.cloud.microsoft`, `*.teams.cloud.microsoft`, `teams.live.com` | Content script reads the captions shown on the meeting page and displays the transcript panel. |
| Host `www.googleapis.com` | Uploads files to the user's Google Drive and reads the signed-in user's name/email for display. |
| Optional host `https://*/*`, `http://*/*` | Requested at runtime only for the AI endpoint the user configures (e.g. a self-hosted Ollama or OpenAI-compatible server). |

**Remote code:** No, I am not using remote code. (All JavaScript is bundled in the package.)

**Data usage** — check:
- *Website content* (the meeting captions/transcript text).
- *Personally identifiable information*: only if Drive is connected (Google account name and email, shown in Settings).
- *Authentication information*: the Google OAuth token and the user's own AI API keys, stored locally.

Then certify:
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL:** required. Publish one at e.g. `https://anace.dev/projects/captions/privacy/` before submitting
(the text in `docs/WIKI.md` can be a starting point, but fix the claim that keys are stored "encrypted": they are stored in plain text in `chrome.storage.local`).

## Before submitting — checklist

- [ ] `npm run typecheck && npm test && npm run package:zip` → upload `release/captions-anace-v<version>.zip`.
- [ ] Privacy policy page online at anace.dev.
- [ ] Homepage URL: `https://anace.dev/projects/captions/` · Support URL: `https://github.com/anace-dev/captions/issues`.
- [ ] Built-in Google OAuth client configured (see [Google Drive without a GCP project per user](#google-drive-without-a-gcp-project-per-user)).
- [ ] Verify the publisher domain `anace.dev` in the dashboard (Account → Verified publisher).

## Google Drive without a GCP project per user

Users don't need their own Google Cloud project: you ship one OAuth client with the extension.

1. Upload the first package as a **draft** to get the permanent extension ID (32 letters).
2. In **your** Google Cloud project (e.g. "Captions by anace.dev"):
   - APIs & Services → enable **Google Drive API**.
   - OAuth consent screen: app name "Captions by anace.dev", support email, homepage `https://anace.dev`,
     privacy policy URL, authorized domain `anace.dev`, scope `.../auth/drive.file` (non-sensitive), publishing status **In production**.
   - Credentials → Create OAuth client ID → type **Web application**, authorized redirect URI
     `https://<extension-id>.chromiumapp.org/` (Edge also works with this flow).
3. Put the client ID in `.env` → `VITE_GOOGLE_CLIENT_ID=...` and rebuild. The Studio hides the Client ID field
   (it moves to "Advanced") and users just click *Connect*.
4. `drive.file` is a non-sensitive scope: no security assessment (CASA) is needed. Submit the consent screen for
   brand verification (domain `anace.dev`, logo, privacy policy) so Google shows your name and logo when users connect.
   While the consent screen is in *Testing*, only the test users you list (max. 100) can connect — switch it to *In production*.

The OAuth client ID is not a secret (it's visible in any extension package). Never put a client **secret** in `.env`.
