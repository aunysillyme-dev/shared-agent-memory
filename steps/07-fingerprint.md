# 7. Fingerprint

Fingerprint each source file.

- Group: collector.
- Input: Original bytes.
- Output: SHA-256 fingerprints.
- Rules: Hash original bytes; distinguish path provenance.
- Failure: Stop on unreadable bytes.
- Module: [src/collector/07-fingerprint.js](../src/collector/07-fingerprint.js).
