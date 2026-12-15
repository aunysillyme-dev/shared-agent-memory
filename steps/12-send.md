# 12. Send

Send batches with the write key.

- Group: collector.
- Input: Packed batches.
- Output: Server acknowledgments.
- Rules: Verify the TLS peer or private socket before sending bearer headers. Time out requests. Mark partial uploads and skip unchanged heartbeats for partial scans.
- Failure: Keep unacknowledged fingerprints unchanged.
- Module: [src/collector/12-send.js](../src/collector/12-send.js).
