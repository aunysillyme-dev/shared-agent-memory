# How it works

Generated from steps/steps.yaml. Change the registry, then run `npm run docs`.

## Collector

1. [Lock](../steps/01-lock.md): Acquire the collector lock.
2. [Load config](../steps/02-load-config.md): Load settings and keys from the environment.
3. [Discover](../steps/03-discover.md): Discover memory through source profiles.
4. [Read](../steps/04-read.md): Read source files without modifying them.
5. [Normalize](../steps/05-normalize.md): Normalize encoding and frontmatter.
6. [Chunk](../steps/06-chunk.md): Split text at headings or paragraphs.
7. [Fingerprint](../steps/07-fingerprint.md): Fingerprint each source file.
8. [Diff](../steps/08-diff.md): Find files changed since acknowledgment.
9. [Inventory](../steps/09-inventory.md): Build a full inventory for each successfully scanned AI.
10. [Reconcile](../steps/10-reconcile.md): Recover missing files from a drop in the server count.
11. [Pack](../steps/11-pack.md): Pack batches within the byte and chunk caps.
12. [Send](../steps/12-send.md): Send batches with the write key.
13. [Save](../steps/13-save.md): Save only acknowledged fingerprints.
14. [Log](../steps/14-log.md): Log counts only.

## Server

15. [Authorize write](../steps/15-authorize-write.md): Check the write key.
16. [Validate](../steps/16-validate.md): Validate the batch schema and limits.
17. [Scan](../steps/17-scan.md): Scan every chunk and path for secrets.
18. [Guard](../steps/18-guard.md): Guard empty inventories and mass deletion.
19. [Dedupe](../steps/19-dedupe.md): Dedupe exact chunk copies.
20. [Embed](../steps/20-embed.md): Embed new chunks.
21. [Link](../steps/21-link.md): Link copies held by different AIs.
22. [Privacy](../steps/22-privacy.md): Apply privacy tags.
23. [Write](../steps/23-write.md): Write the batch in one transaction.
24. [Remove](../steps/24-remove.md): Remove files missing from the inventory.
25. [Ack](../steps/25-ack.md): Reply with acknowledged files.

## Search

26. [Authorize read](../steps/26-authorize-read.md): Check the read key.
27. [Embed query](../steps/27-embed-query.md): Embed the search query.
28. [Filter](../steps/28-filter.md): Filter by scope and privacy tags.
29. [Rank](../steps/29-rank.md): Rank by cosine distance and age.
30. [Frame](../steps/30-frame.md): Frame each hit as stored data.

## Ops

31. [Freshness](../steps/31-freshness.md): Measure freshness for each device.
32. [Alert](../steps/32-alert.md): Report stale or unavailable collection.
33. [Rebuild](../steps/33-rebuild.md): Rebuild the full store safely.
