# 12. Send

Send batches with the write key.

- Group: collector.
- Input: Packed batches.
- Output: Server acknowledgments.
- Rules: Use bearer headers; never put a key in a URL; timeout requests.
- Failure: Keep unacknowledged fingerprints unchanged.
- Module: [src/collector/12-send.js](../src/collector/12-send.js).
