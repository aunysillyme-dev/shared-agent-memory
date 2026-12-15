# 3. Discover

Discover memory through source profiles.

- Group: collector.
- Input: Profiles and user overrides.
- Output: Selected sources.
- Rules: Explicit overrides replace defaults; apply traversal budgets to selected sources; transcripts default off.
- Failure: Stop on invalid profiles or overrides.
- Module: [src/collector/03-discover.js](../src/collector/03-discover.js).
