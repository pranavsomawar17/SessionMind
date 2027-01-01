# SessionMind for Firefox

[Public Firefox listing](https://addons.mozilla.org/en-US/firefox/addon/sessionmind/) · Submit through the [Mozilla Add-ons Developer Hub](https://addons.mozilla.org/en-US/developers/) for public distribution on desktop Firefox. Use the free listing with no paid SessionMind features.

## Listing

**SessionMind** · Productivity

Record meetings and turn them into notes, action items, mind maps and Word reports using local AI or your own API keys.

Open SessionMind on the meeting tab, click Start recording, choose a new or existing project and click Record. Keep the recorder tab open until your report is ready. Toggle your microphone and supported meeting-tab audio from any tab. For other audio, choose a monitor or loopback input if one is available.

- Follow the transcript and review decisions, owners, deadlines and unanswered questions.
- Compare up to three recent reports in the same project and provider.
- Capture slides manually or on a timer, skip repeated screenshots and optionally extract text with a vision model.
- Download a Word report, print to PDF or delete meetings from local history.

SessionMind is free. Local transcription uses bundled Whisper and works with a locally installed Ollama model for reports. No SessionMind account or backend is required. Alternatively, use your own keys for Groq, OpenAI, Gemini, OpenRouter or a compatible HTTPS API. External services may have limits and fees. Cloud providers receive meeting text. Groq and any selected remote speech service receive audio. Enabling OCR sends full screenshots to your chosen provider. Get permission before recording and verify important details against the original discussion.

[Homepage](https://github.com/pranavsomawar17/SessionMind) · [Support](https://github.com/pranavsomawar17/SessionMind/issues) · [Privacy](https://github.com/pranavsomawar17/SessionMind/blob/main/PRIVACY.md)

## Files and reviewer notes

Run `python3 scripts/extension/firefox.py` at the repository root. Upload `SessionMind-Firefox.zip` as the add-on and `SessionMind-Firefox-source.zip` as matching source. [Build instructions](../firefox/BUILD.md) are included in the source. The runtime contains local ONNX model weights and libraries for offline transcription. All executable code is packaged. The add-on requests the selected HTTPS provider domain for cloud profiles. Firefox requires optional all-sites access for background screenshots with tabs.captureTab. Without that grant, foreground screenshots use activeTab. The scripting permission lets the recorder inject listen.js on the selected meeting page for tab audio. The empty frames.html page refreshes Firefox’s extension API after a new permission grant without restarting the recorder.

Open AI settings and choose Ollama with a local chat model installed at 127.0.0.1:11434. If necessary, use the exact extension origin displayed under Connect Ollama to Firefox in OLLAMA_ORIGINS and restart Ollama. Save settings and return to the recorder. Choose the microphone and speak a few sentences with a task and a question. Stop and open the report. Try Word download, history and deletion. To test manual screenshots, press Alt+Shift+M twice on the same meeting slide. Expect a check mark followed by DUP. Allow background screenshots in the recorder, change slides, switch tabs and use the shortcut again. Check that the new image is from the meeting. No test credentials are required for local mode.

[Start](firefox/start.png) · [Project setup](firefox/setup.png) · [Live controls](firefox/live.png) · [Recorder tab](firefox/recorder.png) · [Report](firefox/report.png)

These screenshots use sample meeting data in desktop Firefox.
