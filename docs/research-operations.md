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
