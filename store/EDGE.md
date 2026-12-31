# SessionMind for Microsoft Edge

Use the [Microsoft Edge developer dashboard](https://partner.microsoft.com/dashboard/microsoftedge/public/login) for free, public desktop distribution. Choose Productivity. The [shared store description and permission explanations](README.md) also apply to the Edge build. Link to the [privacy policy](https://github.com/pranavsomawar17/SessionMind/blob/main/PRIVACY.md) and [support](https://github.com/pranavsomawar17/SessionMind/issues).

Build from a clean checkout with `bash scripts/extension/package.sh` followed by `python3 scripts/extension/edge.py`. Upload only `SessionMind-Edge.zip` as the package. Use the [logo](../extension/icons/128.png) and [small tile](images/tile.png) for the store listing. The package uses the same Chromium extension APIs as Chrome and displays Microsoft Edge in the interface.

## Certification notes

SessionMind has no paid features or account requirement. Third-party API usage may incur fees. To test for free, install a local Ollama chat model, run Ollama at 127.0.0.1:11434 and select that model in AI settings. If access is denied, follow Connect Ollama to Microsoft Edge to allow the exact extension origin and restart Ollama. Save settings, play a short spoken presentation in a website tab, open SessionMind, confirm permission and start recording. After several sentences, stop, open the report and try Word export. Meeting history lets you delete the report. Optional screenshot capture can be tested on a static slide with manual timing. Two identical captures should produce one screenshot.

[Report](edge/report.png) and [mind map](edge/map.png) screenshots show a synthetic meeting in Microsoft Edge.

## Partner Center submission for 2.3.0

1. Sign in to the [Edge workspace](https://partner.microsoft.com/dashboard/microsoftedge/public/login) with your Microsoft account. If needed, enroll in the Microsoft Edge program. Review your publisher name and account type carefully before registering. Microsoft does not charge an Edge extension registration fee.
2. Select **Create new extension**, upload `SessionMind-Edge.zip` and verify the displayed name and version. Keep listing images and documentation separate from the ZIP.
3. In Availability choose **Public** and your desired markets. Under Properties select **Productivity**, your support URL and the repository homepage. Use free distribution with no in-app purchases.
4. Under Privacy, describe the single purpose, data handling and permissions using [the shared disclosures](README.md). Include the browser picker permission for custom screenshot sources, optional HTTPS provider access, microphone selection and local storage of the notice acknowledgement. Review each declaration, including external API processing. The extension packages executable code locally. Check that your updated [public policy](https://github.com/pranavsomawar17/SessionMind/blob/main/PRIVACY.md) is live before submission.
5. In Store listings, edit English, paste the description, add the logo, tile and screenshots linked above and save. Useful search terms include meeting notes, transcription, action items, mind map, Whisper and Ollama.
6. Review the preview, choose Publish, include the certification notes above, and submit for certification. Check Partner Center for the status and the final public install link.

[Microsoft registration](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account) · [Microsoft publishing guide](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension)
