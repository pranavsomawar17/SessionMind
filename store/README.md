# SessionMind 2.3 · Chrome Web Store submission

Use the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) with the registered publisher account. The ZIP is the upload package. Store images, the privacy policy and reviewer notes belong in the dashboard outside the ZIP. Public installation becomes available after submission, review and publication.

## Listing

- **Name** — SessionMind
- **Distribution** — Public, free, no in-app purchases
- **Category** — Productivity, Workflow & Planning
- **Language** — English
- **Homepage** — https://github.com/pranavsomawar17/SessionMind
- **Support** — https://github.com/pranavsomawar17/SessionMind/issues
- **Privacy policy** — https://github.com/pranavsomawar17/SessionMind/blob/main/PRIVACY.md
- **Images** — [128 px icon](../extension/icons/128.png), [440 × 280 promotional tile](images/tile.png), [report](images/report.png), [mind map](images/map.png), [settings](images/settings.png), [provider selection](images/provider.png). The four 1280 × 800 screenshots show the actual extension with synthetic meeting data and test credentials.

### Description

Turn a meeting tab into a report you can review, print or download as a Word document. SessionMind captures tab audio when you start recording. Include your microphone if you want your side of the conversation transcribed too.

- See the latest transcript in the popup while the meeting continues.
- Review the executive summary, decisions, action items, deadlines, unresolved questions and risks alongside the transcript.
- Explore a mind map and follow changes across meetings in the same project.
- Capture screenshots manually or on a timer. Repeated frames are skipped. Choose optional OCR to read presentation text.
- Reopen and delete reports from your local meeting history.

SessionMind is free. Use bundled Whisper with a locally installed Ollama model to avoid API fees. You may need to allow this extension’s origin in Ollama. No SessionMind account or backend is required.

You can also bring your own API keys for Groq, OpenAI, Google Gemini, OpenRouter or a compatible HTTPS API. Third-party fees and limits may apply. The selected service receives meeting text and recent project context. Groq transcribes audio remotely. Other cloud options use local transcription unless you select a supported speech API. Enabling OCR sends tab screenshots to the selected provider.

Record only with permission. Microphone recording is independent of the meeting website’s mute setting. Check the transcript before acting on AI-generated reports.

## Privacy practices and permissions

**Single purpose** — Capture a meeting selected by the user and turn it into a private meeting report with a transcript and follow-up tasks.

| Permission | Reason |
| --- | --- |
| activeTab | Check the user-selected tab is a website and prefill the editable meeting title. |
| tabCapture | Obtain that tab’s audio and optional video frames after a user starts recording. |
| desktopCapture | Let the user select a different tab, window or screen for screenshots in the browser picker. |
| offscreen | Continue recording, transcription and reporting while the popup is closed. |
| storage | Maintain the recording preview and remember the last selected project. |
| https://api.groq.com/* | Validate user keys and process audio, meeting text and explicitly enabled OCR through Groq. |
| `https://*/*` (optional) | Users can choose an arbitrary HTTPS API. Saving a profile requests access only to the chosen host for meeting reports and optional audio and OCR requests. |
| http://127.0.0.1/* | List installed models and request reports or optional OCR from the user's local Ollama instance. The content security policy restricts requests to port 11434. |

**Remote code** — No. Scripts, WASM and Whisper assets ship in the package. API responses are treated as data. The extension allows local WebAssembly for Whisper. See [dependency information](../extension/NOTICE.md).

**Data disclosures** — Review the live dashboard categories against [the policy](../PRIVACY.md). Declare personally identifiable information (names and labels), authentication information (API keys), personal communications (meeting audio, transcripts and messages), website content (titles and screenshots), and user activity (recording actions and timing). The extension checks the selected page’s URL locally and does not build a browsing history. No sale, advertising or credit scoring. The publisher should confirm the Limited Use certifications and publisher contact details before submitting.

## Reviewer instructions

1. Open AI settings. There is no SessionMind login. For the key-free path, run local Ollama with a pulled chat model, e.g. `ollama pull qwen2.5:7b`. Set the Ollama server’s `OLLAMA_ORIGINS` to the exact extension origin displayed in **Connect Ollama to Chrome**, restart Ollama and select the model. Alternatively, enter a valid Groq key and use the free-plan preset. Never put private credentials in the listing or ZIP.
2. Set screenshot timing to manual, save, and open the extension on an HTTPS tab playing a short non-sensitive spoken presentation. Check screenshot capture, leave OCR off, confirm recording permission and start. Reopen the popup and take two screenshots of the same static slide. The repeated image is skipped.
3. Stop and generate the report after speech has played. Keep Chrome open through processing. Open the report, download Word, check the screenshot and transcript, then delete the meeting from history.
4. Optional Groq test: enable the separate OCR switch before recording. Use a slide with text, then check extracted text in the report. To test previous context, record a second related meeting in the same project before deleting the first.
5. To test a different provider, choose OpenAI, Google Gemini, OpenRouter or Custom. For Custom enter an OpenAI-compatible HTTPS base URL. Enter your test key and report model ID, leave speech and OCR blank, save and grant access to the selected host. Repeat the recording test. Chrome transcribes audio locally. Changing the custom URL clears entered credentials.

## Build and submit

From a clean checkout, run `bash scripts/extension/package.sh` with Git, Node 22, Python 3 and sha256sum. Upload only `SessionMind-Chrome.zip` under **New item** or the existing listing's **Package** tab. Use a higher manifest version for subsequent uploads. Choose **Public** distribution, complete the listing, privacy and test fields, and submit for review. Verify the published store URL before adding an installation link to the README.

See the official [publishing guide](https://developer.chrome.com/docs/webstore/publish), [listing fields](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) and [privacy practices](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).
