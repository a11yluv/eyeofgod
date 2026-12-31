# Honeypot stages

## Administration — `/admin.html`

A minimal operations-console decoy. It uses text navigation, restrained tables/panels and thin dividers; there is no logo icon, avatar or decorative animation.

The page loads Viewer Confidence, the shared workload client and the decoy page controller. Its workload budget is 10 seconds normally. A Viewer Confidence score of 100 selects the 30-second maximum.

## The Bodies — `/v2/admin.html`

The page title and stage name are **THE BODIES**. The document has no stylesheet, background declaration or authored visual theme. Its body contains only three centered cat photographs. The images are fetched from CATAAS and may not load if that external service is unavailable.

The page runs the same shared worker for a 30-second budget.

## Gates of Hell workload

Both pages run one dedicated Web Worker. Its workload combines:

- Repeated SHA-256 chains (72 rounds per batch by default).
- A bounded memory-mixing pass over an 8 MiB working array.
- Repeated modular squaring with a 521-bit modulus.
- Progress messages and event-loop yields.

The worker caps duration at 30 seconds and memory at 16 MiB, and is terminated on page exit. The budget controls time, not a fixed number of operations: faster devices can complete more batches. Nothing runs indefinitely, and no attempt is made to freeze a visitor's browser.
