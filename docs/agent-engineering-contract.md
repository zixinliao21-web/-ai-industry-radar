# Agent Engineering Research and Publishing Contract V1.0

Agent Engineering is the fourth production collection in VELNAR Research. Candidate Signal, Publication Promoter, Content Validation, Safe Pages Deploy and Research Health Audit use the existing repository workflows.

## Editorial purpose

Production engineering of reliable AI Agents: architecture, state and workflow, memory and context, knowledge and data, evaluation and reliability, development collaboration, and infrastructure.

## Grading

| Grade | Editorial standard | Minimum quality score | Minimum evidence score |
| --- | --- | ---: | ---: |
| S | Major verified architecture or reliability insight with actionable engineering impact | 85 | 20 |
| A | Substantial evidence-backed implementation lesson | 70 | 15 |
| B | Useful, narrower technical finding | 55 | 10 |

Grade S also requires a mechanism score of at least 16. `evidence_maturity` is separate from editorial grade. Only `EXPERIMENTAL` and `PRODUCTION_VALIDATED` are eligible for publication. Use the six production topic IDs `architecture`, `memory-context`, `knowledge-data`, `evaluation-reliability`, `development`, and `infrastructure`. Publication has no quota.

## Canonical storage

- `engineering-index.json` is the manifest. It has `schema_version: "1.0"`, `collection: "agent_engineering"`, `storage: "segmented_index"`, `item_count`, `updated_at`, and ordered `segments` descriptors.
- Each descriptor has a unique four-digit `id`, the matching `engineering-index-segments/segment-NNNN.json` path, a `count` matching the segment's item count, and a boolean `sealed`. Every descriptor before the last is sealed. Sealed segments are immutable. The active segment is append-only. Each V1 segment contains its string `segment` ID and `items`. The manifest total equals the number of indexed articles.
- A segment item records `id`, `title`, `date`, `grade` and `topic`. IDs are unique across all segments. Each has a corresponding `engineering-items/<id>.json` with matching metadata, `article_text`, `sources`, `evidence_maturity`, and `quality_score`. The article ID is a filename-safe string of up to 100 ASCII letters, digits, underscores or hyphens.
- Readers use `agent-engineering.html` for the listing and `engineering-article.html?id=<id>` for articles.

Write the Canonical body in Markdown with populated sections. Cover the engineering problem, mechanism, failure modes, evidence versus inference, tradeoffs, verification approach, and applicability limits. Cite sources. An LLM output alone does not establish engineering evidence. Keep private customer data and credentials out of articles.

## Publishing invariants

Create one atomic commit on the current `main` SHA with the article, touched active or new segment, and manifest. Create `engineering/publish-<suffix>` at that commit. Use an ASCII letter or digit first and letters, digits or hyphens thereafter. Candidate Signal runs on branch creation. The trusted Promoter binds the candidate SHA, checks its parent and Engineering-only file scope, runs the content, history, scope, runtime and lock gates, and advances main only with the expected parent. Preserve existing articles and sealed segments. Reconcile a stale candidate against current main before retrying, preserving the frozen content and its evidence.

After promotion, the exact main commit passes Content Validation. Safe Pages Deploy verifies that release against the source validation, checks latest main, deploys, and runs the live checks. Record `LIVE_VERIFIED` only when the expected SHA matches the healthy, validated Pages Release Status and the live manifest, every referenced segment and every indexed article pass structure validation and match the same commit's Git bytes. Save the deploy and verification evidence. A branch, main commit, successful HTTP status, or workflow result alone does not establish this.

Research Health Audit checks the explicit deployment SHA when supplied. For scheduled or manual audits without a SHA, the audit uses successful main deployment evidence from GitHub's `github-pages` environment. It records the checked-out Canonical snapshot, expected and observed SHA, manifest and segment counts, latest article, and file-level discrepancies. A missing independent SHA or unavailable access is `UNKNOWN`. A missing required file, malformed data, mismatched content or mismatched SHA is `FAILED`. An empty archive has `NOT_APPLICABLE` article checks.

## Research preflight

1. Resolve the repository's current main SHA through GitHub and read Canonical files at that ref. For the GitHub connector, use the repository name, repository-relative path and explicit ref. A GitHub API file request uses `GET /repos/{owner}/{repo}/contents/{path}?ref={sha}`.
2. Verify live Pages against the recorded deployment SHA. Use the trusted main release workflow's live check if the research task cannot access Pages directly. From the repository's successful Safe Pages Deploy or Research Health Audit run, use the GitHub Actions job and log readers to obtain the `Agent Engineering live verification` result. Research Health Audit also attaches it as `agent-engineering-health`. This is evidence produced by the workflow's live HTTPS and Git comparison. A repository file read or a green workflow badge alone cannot supply it.
3. For a new research run, require the latest applicable production result to report `SUCCESS`, `canonical_match: SUCCESS`, and both `expected_sha` and `live_sha` equal to the current main SHA. A stale successful run cannot clear a newer failure or a main/Pages mismatch. Record the exact run ID and SHA before proceeding.
4. Record the tool, URL or repository path, ref, and original error on failure. A 404 applies to the exact request. Recheck host, ref, path, case and access. If neither the live check nor trusted workflow evidence is available, report `UNKNOWN` and preserve any frozen candidate.

The November 27 scheduled research run reported a tool URL rejection for public Pages resources that were reachable independently. Use the GitHub Actions evidence path for that environment. The exact request behind the earlier GitHub file 404 is unavailable, and that earlier cause remains `UNKNOWN`.

## Explanation figures and examples

Optional `explanation` can contain `figures`, `examples`, or both. Each supplied array is nonempty. A figure has `title`, `caption`, `after`, and one to twelve `steps`. Each step has a nonempty `label` and `detail`, and may have a boolean `warn`. An example has `title`, `text`, and `after`. Set each `after` to the exact text of an H2 or H3 in `article_text`. The renderer uses text-only DOM and SVG. Label hypothetical examples separately from observed evidence. AE-001 predates Canonical `explanation` and has existing renderer-provided supplements. AE-002 stores its figures and example in the article JSON.
