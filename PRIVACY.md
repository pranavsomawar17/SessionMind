# SessionMind browser extension privacy policy

This policy covers the standalone Chrome, Microsoft Edge and Firefox extensions, version 2.2. SessionMind captures meetings you choose and creates transcripts, screenshots and reports. The developer does not operate a SessionMind server for this extension or receive your recordings, API keys or meeting history.

## What the extension handles

- In Chrome and Microsoft Edge, opening the popup reads the active tab’s address to check eligibility and uses its title as an editable meeting title. The extension does not scan browsing history.
- All versions require confirmation and a click on **Start recording**. Chrome and Microsoft Edge capture the selected tab’s audio. Optional microphone capture can include your own voice even while muted on the meeting website. The optional speaker label identifies that microphone track.
- In Firefox, a dedicated recorder tab uses your chosen microphone or system input and can request shared audio through the screen picker. The microphone can pick up your voice even if the meeting is muted. Screen or window sharing is required for shared audio. Without screenshots enabled, the extension does not save or send video frames. The toolbar button returns to the recorder tab by its ID.
- Optional screenshots capture the entire visible tab in Chrome and Microsoft Edge or the selected sharing area in Firefox, which may include faces, names, messages and shared material. Timed mode starts at the first available frame. Manual mode waits for your click. Duplicate detection compares small previews locally and can use extracted text when OCR is enabled.
- The extension handles your project and meeting names, spoken language, model choices, credentials, transcript, extracted text, meeting times, decisions, questions, tasks and generated reports. Meeting content can include sensitive information. Obtain permission from all participants before recording or sharing it.

## Where data goes

**Firefox cloud permissions.** Saving a cloud profile asks for access to the provider host and permission to transmit identifying information, authentication information, personal communications and website content. You can decline and use local Whisper with a locally installed Ollama model. Revoke these permissions from the add-on’s Permissions and data panel to block future cloud requests.

**Groq mode.** Saving settings checks API keys and model availability with Groq. When recording, audio is sent directly to Groq over HTTPS for transcription. The meeting title, transcript, speaker labels, extracted slide text and limited context from up to three earlier Groq reports in the same project can be sent to Groq for summarization and reports. Full screenshots are sent to Groq only when you enable Groq OCR for that recording. Backup keys may be used for the same requests. Only add keys authorized to process that meeting’s data. Your Groq account settings and [Groq’s data policies](https://console.groq.com/docs/your-data) govern its processing and retention.

**OpenAI, Google Gemini, OpenRouter and custom APIs.** When you save a profile with keys, the browser requests permission for the selected HTTPS host. The extension uses that permission to contact the API. The selected provider receives your API key, model ID, meeting title, transcript, speaker labels, extracted text and relevant context from up to three earlier reports in the same project with the same provider. For custom APIs the full base URL must also match. The browser transcribes audio locally unless you enter a remote speech model, which sends audio to that API. Full screenshots go to that API only when you turn on OCR for the meeting.

Use only trusted APIs and backup keys authorized for the same data. A provider such as OpenRouter may route requests to other model providers. Check your chosen service’s data handling, retention and pricing before recording. Switching providers keeps credentials separate. Changing the custom URL clears the key fields. Retrying a meeting requires its original provider, custom URL if applicable and transcription mode.

**Ollama mode.** Bundled Whisper runs in your browser. The extension checks for models and sends meeting text and recent local project context to your Ollama server at 127.0.0.1 on port 11434. Enabling local OCR also sends it screenshots. Use locally installed models. The extension sends no meeting data or Groq credentials to Groq in this mode. A retry of an earlier meeting uses its original provider.

SessionMind does not sell data, use it for advertising, send analytics, or use meeting content to train models. The extension uses and transfers information only to provide the meeting capture and reporting features described here, consistent with the [Chrome Web Store Limited Use requirements](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

## Storage and deletion

The extension keeps audio segments in memory during transcription, including failed segments pending retry. Click Stop to finish processing. In Chrome and Microsoft Edge, closing the captured meeting tab also stops recording and starts processing. Closing the Firefox recorder tab or the browser discards any unprocessed audio.

Settings, keys, meeting content and screenshots are stored in the extension’s local IndexedDB using AES-GCM encryption with a non-exportable key in the same browser profile. This does not protect against someone controlling that profile. Record identifiers and screenshot timestamps remain in database indexes. Chrome and Microsoft Edge local storage remembers the last project identifier. In Firefox, session storage remembers the recorder tab identifier. In all three browsers, session storage holds recording status, the title, a transcript excerpt and report preview until reset or browser shutdown. The extension does not sync its database across devices.

Select each provider in **AI settings**, remove its keys and save. You can also revoke optional host access in your browser’s extension settings. Stop any active recording first, as it can retain settings in memory. Use **Meeting history → Delete meeting** to delete that meeting and its screenshots. Later reports that reference an earlier meeting are independent copies. Uninstalling removes the extension’s local data. Downloaded Word documents, printed copies and files exported as PDFs are outside the extension and must be deleted separately. Local deletion does not remove data already processed by an external provider.

For questions, contact the maintainer through [SessionMind support](https://github.com/pranavsomawar17/SessionMind/issues). Do not include credentials, recordings or private meeting content in public issues.
