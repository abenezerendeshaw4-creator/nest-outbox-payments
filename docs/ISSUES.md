# Known gaps / planned work

Each item below can be opened as a GitHub issue. They are real limitations of the current code.

## Bugs

### RabbitMqPublisher can open duplicate connections under concurrent publishes
`getChannel()` lazily connects, but two calls that arrive before the first `connect()` resolves will each open a connection and channel. Only the last one is kept, and the other leaks. The relay publishes sequentially today, so this doesn't show up yet, but any concurrent caller would trigger it.
**Done when:** concurrent `publish()` calls share a single in-flight connection promise, with a unit test proving `connect` is called once.

### Webhooks for unknown references return 404 forever
If a provider calls back before our transaction commits, or with a reference we never issued, we return 404 and the provider retries indefinitely.
**Done when:** unmatched events are stored in an `unmatched_webhooks` table, acknowledged with 202, and reconciled by a job.

## Features

### Dead-letter outbox events that exhaust retries
Rows with `attempts >= OUTBOX_MAX_ATTEMPTS` are silently skipped forever.
**Done when:** they get a `dead_lettered_at` timestamp, the count shows up in `/health`, and there's an endpoint/CLI command to requeue them.

### Refunds
Add `SUCCEEDED → REFUNDED` and partial refunds, with a `refunds` table and `payment.refunded` events.

### Scope idempotency keys per client
Keys are global right now, so two different API clients using the same key would collide. Scope by an authenticated client id once API-key auth is added.

## Maintenance

### Expire idempotency keys and purge published outbox rows
Both tables grow without bound. Add a scheduled cleanup with configurable retention (for example, keys 24h, published events 7d).

### Don't hold row locks during network I/O in the relay
The relay publishes while its `FOR UPDATE` transaction is open. Under a slow broker this holds locks and a DB connection. Refactor to a short claim step (set `locked_until`), publish outside the transaction, then mark the rows published.
