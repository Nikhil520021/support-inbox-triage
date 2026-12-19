# Support inbox triage

A local-first Node.js prototype for a support team. It categorizes emails, matches unambiguous service request IDs to the supplied field-service export, routes risky or unclear messages to people, and drafts evidence-based replies for straightforward service-status questions. It never sends messages and does not call an AI service.

## Live review dashboard

The interactive [review dashboard](https://nikhil520021.github.io/support-inbox-triage/) presents the fixture, ticket evidence, routing reason and suggested replies. It is a read-only demo using fictional data; it has no connection to an inbox and cannot send a reply. GitHub Actions deploys the static files in `site/` after pushes to `main`.

## Run

Requires Node.js 20 or later. In this directory:

```sh
npm run run
npm test
```

The run writes `output/triage.csv` and `output/triage.json` for all 24 messages. To point it at other exports:

```sh
node src/triage.js path/to/client-inbox.json path/to/tickets.json path/to/output
```

The inbox file can be either an array or an object with an `inbox` array. The ticket file can be an array or an object with `exported_at` and `tickets`. The sample uses the challenge’s supplied structure. Ticket IDs must match exactly; the code deliberately does not infer a ticket from a truncated reference.

## Review decisions

Each row includes the original message, category, ticket context when matched, routing reason, optional draft and `send_automatically: false`. Sensitive identity, safety, financial, cancellation, complaint, duplicate, incomplete-ID and unmatched cases are held for human review. Drafts state the export timestamp and avoid claims about live technician location. Check the source ticket before using any draft.

## Data and limits

The challenge data is fictional. The Aadhaar and phone values in the provided sample have been redacted in the public fixture and generated outputs. Rules are intentionally narrow; they can miss nuanced intent and Hindi text requires human review. The field-service export is a point-in-time snapshot, not a live system. This is a review aid, not an autonomous responder.

The client-facing note, including the pushback and next steps, is in [CLIENT_NOTE.md](CLIENT_NOTE.md).
