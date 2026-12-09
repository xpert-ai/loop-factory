---
'@xpert-ai/plugin-loopfactory': patch
---

Emit a resource card after `file_delivery_start` returns a committed pipeline instance. The card uses the delivery title and opens the existing Project timeline with that instance selected, without pinning a round. Retries retain the same resource identity. Card emission failures preserve the successful start receipt and never restart pipeline work.
