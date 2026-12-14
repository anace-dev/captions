# Chrome Web Store — Privacy tab answers

Answers for the *Privacidade / Privacy practices* tab of the Developer Dashboard. Each text fits the 1,000-character limit.

## Single purpose

```
Captions transcribes Google Meet and Microsoft Teams meetings from the captions already shown on the meeting page, and lets the user review, summarize, export and back up those transcripts. It reads the on-screen captions, shows a live transcript panel only to the user, and saves the transcript locally in the browser. Everything else in the extension (AI summaries with the user's own provider, export to files, optional Google Drive backup) works on those meeting transcripts. It does not record audio, does not join the call as a bot, and does not run on any other website.
```

## Permission justifications

**storage**
```
Saves the user's settings (interface language, theme, AI provider and model, export and Google Drive preferences, recurring-meeting rules) in chrome.storage.local, and the state of the capture running in each meeting tab in chrome.storage.session, so the popup, the meeting panel and the Studio page show the same status.
```

**unlimitedStorage**
```
Transcripts are stored only on the user's device, in IndexedDB, because the extension has no server. A long meeting produces thousands of caption lines, and users keep months of meeting history to search, summarize and export later. Without unlimitedStorage, the default quota could be reached and new transcripts could fail to save or be evicted. The user can delete meetings at any time, set automatic cleanup in Settings, and uninstalling the extension removes all data.
```

**downloads**
```
Used to save a meeting transcript as a Markdown, plain-text or JSON file in the user's Downloads folder when the user clicks Export, or automatically at the end of a meeting if the user turns on automatic export. Files are placed in dated subfolders. The extension does not download anything from the internet with this permission.
```

**identity**
```
Used only if the user chooses to connect Google Drive for backups. chrome.identity runs the Google OAuth sign-in to obtain an access token with the drive.file scope, so the extension can create and update the transcript files it uploads to the user's own Drive. drive.file only gives access to files created by the extension. If the user never connects Drive, this permission is not used.
```

**Host permissions**
```
meet.google.com, teams.microsoft.com, *.teams.microsoft.com, teams.cloud.microsoft, *.teams.cloud.microsoft, teams.live.com: the content script runs only on these meeting sites to read the captions displayed on the page and to show the transcript panel to the user. It runs on no other site.

www.googleapis.com: to upload the transcript files to the user's Google Drive (Drive API) and show the connected account name and email, only when the user connects Drive.

Optional https://*/* and http://*/*: never requested at install. The extension asks for access to one specific address only when the user configures a custom AI server, such as a local Ollama (http://localhost) or a self-hosted OpenAI-compatible endpoint, so the browser can send the transcript to that server at the user's request.
```

## Data usage — what to check

| Category | Check? | Why |
| :--- | :--- | :--- |
| Personally identifiable information | **Yes** | Participants' names come with every caption line, and if Drive is connected the extension stores the Google account name and email to show it in Settings. |
| Health information | No | |
| Financial and payment information | No | |
| Authentication information | **Yes** | It stores the user's own AI API keys and the Google OAuth token locally, and sends each key only to the provider it belongs to. |
| Personal communications | **Yes** | Meeting transcripts are the content of people's conversations. |
| Location | No | |
| Web history | No | It only stores the URL and title of the meeting being transcribed, as part of that meeting's record, not the user's browsing. |
| User activity | No | No click, keystroke, mouse or network monitoring. |
| Website content | **Yes** | The extension reads the caption text from the Meet and Teams pages. |

Check the three certifications (no sale or transfer outside approved uses, no unrelated use, no creditworthiness or lending use). They are all true for Captions: there is no server, data goes only to the AI provider and the Drive account the user configures, at the user's request.

## Privacy policy URL

Required, because the extension handles the data above. Suggested address: `https://anace.dev/projects/captions/privacy/`. The page must be online before submitting.
