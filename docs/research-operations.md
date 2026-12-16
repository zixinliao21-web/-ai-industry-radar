# VELNAR research operations pilot

The library remains public and is designed for VELNAR members. The target publishing window for each collection is daily from 09:00 to 10:00 Asia/Shanghai, with 10:00 as the cutoff. This is the target schedule. Confirm the saved ChatGPT schedule and its time zone before activating each collection. Start with Industry and preserve each collection's research and publication contract.

## One Industry issue

1. Record the issue by its Beijing date, for example `industry/2026-11-29`. Begin research ahead of the window. Existing editorial rules determine whether the issue has a qualified article.
2. Freeze the article, sources, and article ID once. Use the existing `radar/publish-*` candidate flow. Keep the original canonical body on retry. A GitHub tool rejection or unavailable Pages check must be reported as such. The research task does not need to verify Pages before handing off an otherwise valid candidate.
3. Record the candidate branch and exact commit, then the Candidate Signal, Promoter, Content Validation, Safe Pages Deploy and Health Audit runs. A candidate that has not been deployed remains received. When a duplicate is already indexed, verify the existing article instead of preparing a second copy.
4. Obtain the exact SHA from the successful `github-pages` deployment. From a checkout with both Git commits, run `node scripts/check-industry-publication.js <candidate-sha> <deployed-sha>`. The command is read-only. It checks that the deployment contains the candidate, then compares the live manifest, the article's index segment and the exact frozen article bytes. When a later release contains an unchanged article, the receipt records both identities.

Use one outcome per planned window:

| Outcome | Required evidence |
| --- | --- |
| `LIVE_VERIFIED` | Candidate and deployed SHAs, successful release gates, and matching live bytes. Record the verification time so the cutoff can be assessed. |
| `NO_QUALIFIED_SIGNAL` | Completed research and an editorial reason for publishing nothing. |
| `BLOCKED` | A known failing step, with the error and any retained candidate SHA. A received but unverified article stays pending until the cutoff, then becomes blocked if the failing step is known. |
| `MISSING` | No verifiable result by the cutoff. A task marked completed without a receipt does not establish a published result. |

For the first trial, record these fields alongside the existing workflow runs. Add automated window checks only after proving that the scheduled research task can hand off a genuine article through the existing path.

## GitHub connector preflight

Use the tool's own parameter names. In the current connector, `fetch_commit` takes `repo_full_name` and `commit_sha`; pass `main` as the ref to resolve the current commit. `fetch_file` takes `repository_full_name`, `path`, and `ref`. Read `news-index.json` and then its active segment using the resolved SHA for both file requests. Record the SHA, article count, and actual segment count.

If `fetch_file` rejects a request because `repository_full_name` is missing, correct the parameter and retry once. Record the original error, tool and path if the retry fails. A request rejected by parameter validation does not establish a GitHub permission or availability problem.

For the first scheduled run, record the run time and the last completed step: repository read, primary-source verification and deduplication, frozen Canonical article with ID, or candidate branch with exact SHA. A manual chat diagnostic validates only its own execution context. Report no qualified signal only after research and deduplication have actually finished. Keep the frozen article if GitHub rejects the candidate handoff.
