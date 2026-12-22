# 5. Normalize

Normalize encoding and frontmatter.

- Group: collector.
- Input: Text bytes.
- Output: Normalized text.
- Rules: Decode UTF-8 or BOM-marked UTF-16 and remove only leading frontmatter, including an empty block.
- Failure: Reject invalid encoding.
- Module: [src/collector/05-normalize.js](../src/collector/05-normalize.js).
