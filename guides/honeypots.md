# Honeypot stages

The repository contains two browser-side honeypot stages. They are separate from the real destination and do not grant verification clearance.

## Administration — `/admin.html`

The Administration stage is a read-only operations-console presentation. Its visual treatment uses restrained typography, neutral surfaces, plain text navigation and thin dividers. It does not use decorative icons, avatars or animated branding.

The page loads Viewer Confidence, the shared workload client and the Administration controller. The default workload budget is 10 seconds. A Viewer Confidence score of 100 selects the 30-second maximum.

## The Bodies — `/v2/admin.html`

The stage name is **THE BODIES**. The document has no stylesheet, authored background, inline style or visual theme. Its body contains three centered cat photographs and no additional presentation elements.

The photographs are requested from CATAAS. Availability depends on that external image service. The page starts the shared background worker with a 30-second budget.

## Viewer Confidence

Viewer Confidence runs only on the honeypot pages. It records browser and capability information in memory for the current page, including available APIs, browser family, selected browser properties, WebGL information when exposed and recognised automation globals.

The score is a heuristic, not a probability or verified identity result. The probe does not inspect `navigator.webdriver`, transmit its report or store the profile persistently.

## Gates of Hell workload

Both stages use a shared worker client and a dedicated Web Worker. Each calculation batch combines:

- A chained SHA-256 digest.
- A bounded memory-mixing pass.
- Modular squaring with a 521-bit modulus.

The worker allows one instance per page, limits execution to 30 seconds and working memory to 16 MiB, emits progress updates and yields to the event loop. The page lifecycle handler terminates the worker when the visitor leaves.

The configured budget limits time rather than the number of completed operations. Throughput therefore varies with device and browser performance. The workload is finite and does not attempt to freeze a visitor's browser.
