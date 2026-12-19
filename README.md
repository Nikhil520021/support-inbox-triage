# Support inbox triage

A small, local-first Node.js prototype that matches support emails to ticket exports, routes messages for review, and drafts a cautious acknowledgement for all 24 fixture messages. It never sends email and does not call an AI service: deterministic rules make the first run repeatable and easy to inspect.

> **Data note:** The challenge’s `client-inbox.json` and ticket export were not available in the workspace. The included fixtures are synthetic examples, not the client's supplied data. Replace them before drawing conclusions about real traffic.

## Run

Requires Node.js 20 or later. From this directory:

```sh
npm run run
npm test
```

The run writes `output/triage.csv` and `output/triage.json`. To use other files:

```sh
node src/triage.js path/to/client-inbox.json path/to/tickets.json path/to/output
```

Both input files are JSON arrays. Inbox items need `id`, `from`, `subject`, `body`, and `ticket_id`; tickets need `id`, `status`, `priority`, and `note`. Every output includes a category, reason, ticket context, draft and `send_automatically: false`. High-priority and sensitive requests are marked `human_review`.

## Output

The committed `output/` files show the result for each of the 24 included messages. Start with the disposition and reason columns, then inspect ticket context and draft before any use. The drafts intentionally avoid claims about refunds, account actions, eligibility, delivery dates, or policy.

## Limits and next step

Keyword rules can misclassify messages and can miss implicit risk. Ticket notes may be stale or incomplete. This is a review aid, not an autonomous responder. The client note and proposed pilot are in [CLIENT_NOTE.md](CLIENT_NOTE.md).
