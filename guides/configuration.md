# Configuration reference

The generated `installation/config.json` is the structured reference for an Eye of God installation.

| Section | Purpose |
| --- | --- |
| `project` | Project identity and hosting model |
| `protocol` | Clearance version, assessment version, Base32 token and proof format |
| `gate` | Entry, destination, proof worker and challenge profile parameters |
| `honeypots.rootAdmin` | Root administration decoy path and 10/30-second work budgets |
| `honeypots.bodies` | The Bodies path, no-style appearance, cat count and workload budget |
| `decoyWorkload` | Shared worker duration, memory and concurrency caps |
| `restrictions` | Collection, persistence, clearance and safety restrictions |

The live site implementation embeds its settings in the page scripts. Editing this JSON file alone does not change the hosted pages. Update the corresponding runtime script when changing live settings, then validate both the installer configuration and the deployed code.
