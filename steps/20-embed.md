# 20. Embed

Embed new chunks.

- Group: server.
- Input: Unique unseen texts and embedder.
- Output: Vectors.
- Rules: Use a trusted embedding endpoint; require finite normalized vectors with 768 dimensions.
- Failure: Write nothing on embedder failure.
- Module: [src/server/20-embed.js](../src/server/20-embed.js).
