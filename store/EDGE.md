# SessionMind for Microsoft Edge

Use the [Microsoft Edge developer dashboard](https://partner.microsoft.com/dashboard/microsoftedge/public/login) for free, public desktop distribution. Choose Productivity. The [shared store description and permission explanations](README.md) also apply to the Edge build. Link to the [privacy policy](https://github.com/pranavsomawar17/SessionMind/blob/main/PRIVACY.md) and [support](https://github.com/pranavsomawar17/SessionMind/issues).

Build from a clean checkout with `bash scripts/extension/package.sh` followed by `python3 scripts/extension/edge.py`. Upload only `SessionMind-Edge.zip` as the package. Use the [logo](../extension/icons/128.png) and [small tile](images/tile.png) for the store listing. The package uses the same Chromium extension APIs as Chrome and displays Microsoft Edge in the interface.

## Certification notes

SessionMind has no paid features or account requirement. Third-party API usage may incur fees. To test for free, install a local Ollama chat model, run Ollama at 127.0.0.1:11434 and select that model in AI settings. If access is denied, follow Connect Ollama to Microsoft Edge to allow the exact extension origin and restart Ollama. Save settings, play a short spoken presentation in a website tab, open SessionMind, confirm permission and start recording. After several sentences, stop, open the report and try Word export. Meeting history lets you delete the report. Optional screenshot capture can be tested on a static slide with manual timing. Two identical captures should produce one screenshot.

[Report](edge/report.png) and [mind map](edge/map.png) screenshots show a synthetic meeting in Microsoft Edge.
