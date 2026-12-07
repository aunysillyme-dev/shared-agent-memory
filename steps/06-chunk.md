# 6. Chunk

Split text at headings or paragraphs.

- Group: collector.
- Input: Normalized text.
- Output: Ordered chunks.
- Rules: Cap chunks at 1500 UTF-16 code units; preserve complete Unicode characters and all non-frontmatter text.
- Failure: Stop on invalid text.
- Module: [src/collector/06-chunk.js](../src/collector/06-chunk.js).
