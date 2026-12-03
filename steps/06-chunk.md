# 6. Chunk

Split text at headings or paragraphs.

- Group: collector.
- Input: Normalized text.
- Output: Ordered chunks.
- Rules: Target 1500 characters; preserve all non-frontmatter text.
- Failure: Stop on invalid text.
- Module: [src/collector/06-chunk.js](../src/collector/06-chunk.js).
