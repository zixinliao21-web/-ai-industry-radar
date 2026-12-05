# Business Judgment publishing contract

This production collection is independent of Industry Radar, Consumer Radar,
Weekly Deep Read and Agent Engineering. It covers recurring pain, established
workarounds, buyer and budget, incentives, switching costs, distribution, and
when to stop. Each article distinguishes observation from inference, uses primary
evidence and gives the reader a small decision or experiment. No filler quota.
Do not publish internal team, customer, school or interview-identifying details.

- `business-judgment.html` is the Level 1 archive (unread/read cards only).
- `business-article.html?id=issue-NNN` is the Level 2 full article page.
- `business-judgment.json` schema 1.0 / collection `business_judgment` is the only
  content store; `updated_at` is an ISO timestamp. `items` is append-only.
- Each item has the next unused `issue-NNN` ID, ISO calendar `date`, `title`,
  `topic`, `summary`, and complete `blocks`. Supported types are `heading`,
  `paragraph`, `quote` (with `runs`), `list`, `ordered_list` (with `items`
  consisting of run arrays), and `decision_card` (with `title` and `rows`
  of `label`/ `text`). A run is `{ "text": "...", "strong": true }` or
  `{ "text": "source", "href": "https://..." }`; optional attributes may be
  omitted. Do not use HTML or script. Cite checked primary sources in the body.
  Existing entries, ordering and content are immutable; use a separate issue
  for corrections.
- Freeze one complete issue, deduplicate the whole archive and pending refs,
  append only that issue, update the timestamp, and create one atomic commit
  based on latest clean main. Only `business-judgment.json` may change. Verify
  exact stored bytes, parent and scope; recheck main before creating
  `business/publish-<ascii-suffix>`. Use Candidate Signal / the trusted Promoter,
  never write main directly for editorial publishing. Defer while another
  publication is in flight.
- A candidate or main commit is not proof of publication. Require successful
  exact-SHA Content Validation and Safe Pages Deploy live verification, which
  checks archive, article template, live manifest content against Git, and lists
  the latest issue ID. Confirm the new ID and body on the production article
  route. Record evidence. On tool access gaps or failed gates, preserve the
  complete draft; do not weaken controls.
