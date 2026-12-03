# 5. Normalize

Normalize encoding and frontmatter.

- Group: collector.
- Input: Text bytes.
- Output: Normalized text.
- Rules: Decode UTF-8 or BOM-marked UTF-16; remove only leading frontmatter.
- Failure: Reject invalid encoding.
- Module: [src/collector/05-normalize.js](../src/collector/05-normalize.js).
