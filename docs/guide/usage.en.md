# Quota, local usage and alerts

[Home](../../README.md) · [简体中文](usage.md)

## Quota and ledger

- **Quota bubble.** A ten-segment battery shows the remaining quota and reset time, with today's Tokens below. When a weekly quota is exhausted, the 5-hour window in the same bucket shows 0% until the weekly limit resets. Pro accounts that report only a weekly quota can show an optional **Unlimited** 5-hour row whose progress follows the weekly quota. Reset times use the reporting time zone, and background updates preserve the reading position.
- **Dialogue and sounds.** Tap once for usage, again for dialogue, and a third time to close. You can also click the open bubble for the last two steps. DragonGirl has 50 everyday lines, and Maro, Kokkoro, and Kanna each have 24. Each companion has 10 additional task lines. Assign sounds and volume per event, set quiet hours, or add your own audio clips.
- **Accounts, local ledger, and tests.** Discover default and Cockpit instance folders or add a folder manually. Shared-account quotas are marked. The ledger includes date, instance, project, model, source, and speed filters, a model breakdown, a yearly heatmap, session details, and CSV or JSON export. Account tests compare the same prompt across accounts and support shared models, reasoning effort, concurrency, cancellation, previews, and local history.
- **Token activity.** The ledger opens with a yearly heatmap. Choose the line chart to see the latest 30 days. Scroll horizontally or drag to see earlier dates. The summary covers the selected year.
- **Task and budget alerts.** Task notifications read session logs independently of the ledger. The default check interval is 2 seconds, adjustable from 2–60 seconds in **System Settings → Sound**. Optional subagent completion alerts are shown individually and give main tasks priority. Low quota, token budget, and estimated-cost alerts are also available.
- **Star envelope.** When Codex Desktop sends a question or approval notification, a count appears beside your companion. Click the envelope to see conversation names, request types, and wait times. The top × collapses the list. The ⊖ beside an entry dismisses just that reminder. Requests stay visible when bubbles disappear or you switch characters. Each character has a matching envelope. Custom images use purple.
- With multiple Codex instances, a single companion shows the total count and labels each request with its instance name or alias. If you enable one companion per instance in Follow mode, each companion shows only its own requests and hides the envelope when it has none.
- A card with several questions counts once. Both sounds start off. Enable them separately under **System Settings → Sound**. Your volume and quiet hours apply. DragonGirl sends no extra system notification.
- **Reset tracker.** See public Codex reset statistics, a calendar, and announcements. Use **Refresh** to check for new posts and **System Settings → Sound** to enable Tibo alerts. [Data from Codex Resets](https://codex-resets.com/)
- **Local data.** Settings and statistics stay on this device. You can import or export settings, back up the ledger, and rebuild the index.

- **Composer Tokens** are off by default. On macOS and Windows, enable **Show Tokens in the composer** under **System Settings → Appearance** and save. The overlay shows this turn’s usage and the cache hit rate for the current local conversation. DragonGirl locates the composer by analyzing the bottom of the Codex window locally. It never saves or uploads frames and stops capture when you leave the local conversation. macOS requires Screen Recording permission.
  On Windows 10 and Windows 11 before 24H2, DragonGirl automatically avoids the capture API that can slow down virtual desktop switching. After repeated capture failures, the counter pauses. Reopen the conversation to retry.

## Auto-resume and provider queries

### Auto-resume after a usage limit

In **System Settings → Behavior**, enable **Resume after usage limits reset** and save. This is off by default. Keep DragonGirl running and the original chat open in Codex. Each new usage-limit event identifies its own instance and main chat. Subagents, hidden instances and interruptions from before activation are excluded.

Once a live account check confirms usage is available, DragonGirl waits 30 seconds by default, checks again and queues one “Continue” message in the same chat. Each chat defaults to one consecutive resume. Starting a new turn yourself resets the count. Open **Advanced settings** to edit the message, delay or limit (1–10).

Changes to the account, folder or chat, pending messages, and unavailable quota or queue information block submission. Each failed turn gets at most one attempt, even if the reply is lost. This requires a CLI with experimental queue support. Manual input can still arrive between the last check and submission. Switching the feature off and saving stops monitoring without interrupting tasks. Already queued messages may run when you reopen the chat. Review or remove them in Codex.

DragonGirl opens a separate CLI connection to verify the original chat only after a usage-limit event. Pending task IDs and identity fingerprints stay in the local snapshot. Settings imports and exports clear the authorization and custom message. Attempt records in `auto-resume/` prevent retries across restarts.

### Account tests

A test consumes the selected accounts' real quota. It launches new sessions in an empty working directory with restricted tools. Compare responses yourself with the pelican animation or a custom prompt. For an HTML preview, ask for a self-contained page with inline assets.

New tests default to GPT-6 Astra, medium reasoning effort, and one concurrent run. History shows ten runs per page, with preview, status, duration, and token counts for each account. Choose **View** for details. Some CLI versions load global instructions from each account directory. The app records the instruction count locally, and those differences can affect comparisons.

### API usage queries

DragonGirl reads plan quotas automatically when you sign in with ChatGPT. With an API key or a gateway that handles sign-in, Codex may have no subscription quota to show. Local token tracking still works without additional setup. To check a balance or bill, choose **Configure API usage** on the instance card or select an instance in **System Settings → Instance**.

- **New API · API key** requires only the gateway URL and API key. If the provider supports [`/api/usage/token/`](https://github.com/QuantumNous/new-api/blob/main/controller/token.go), you can see usage, remaining quota, and the limit for that key. The account balance appears separately when the provider shares it. Even an unlimited key can draw from a limited account balance. Leave both conversion fields blank to show points, or enter the provider’s rate and unit.
- **New API · Account balance** uses the dashboard access token and user ID to query `/api/user/self`. Leave both conversion fields blank to show points. Existing configurations keep their saved rate and unit.
- **Sub2API** reads `/v1/usage` with the gateway URL and key. New API and Sub2API both accept base URLs with or without a trailing `/v1`.
- **Custom gateways** support GET and JSON POST with Bearer, custom header, query parameter, or no authentication. Use numeric field paths like `data.balance` or `data.0.balance`. To enable estimates, choose a field that the provider documents as cumulative usage or as a balance without a time window, and enter the provider's unit and scope.
- **OpenAI API** uses an organization Admin API Key with usage read access to show spend, tokens, and requests for the current UTC month. The report covers the whole organization or the selected project. With a standard API key, check [OpenAI Usage](https://platform.openai.com/usage) for activity and [organization billing](https://platform.openai.com/settings/organization/billing/overview) for prepaid balances.

Choose **Save and query** to see results on the instance card and in the usage bubble. Configured relays refresh periodically and when a main task ends. Completion bubbles show the turn estimate and today's observed spend. Tap the companion for the last turn, today's observed spend, and the available balance. Custom templates can show these values with `{quota}`. The account overview also shows the latest readings and query status.

Estimates use changes in cumulative usage where available, or decreases in a wallet balance or remaining key quota. When Sub2API reports the key's actual daily spend, the bubble displays that figure using the provider's date boundary. Otherwise, today's estimate covers changes between successful readings on the same day in the ledger time zone. Shared wallet or key usage can contribute to the change. A missing starting reading, overlapping tasks, or delayed reporting can leave the turn estimate unknown. Observation data is stored separately on the device and remains available after a restart.

Each source is tied to an instance directory. Update or remove it when switching providers. Codex gateways that support `usage_url` and official OpenAI reports continue to show their respective monthly figures.

Use each credential only with its trusted provider. Remote URLs require HTTPS. HTTP is available for loopback addresses. Enter secrets in the credential field and keep them out of URLs and JSON bodies. DragonGirl encrypts the configuration locally using the system credential store and excludes it from settings exports. Linux requires a working system keyring.

## Local data and accounting

### Usage accounting

In System Settings → Statistics → Ledger time zone, follow the system or search by city or time zone, such as `Asia/Singapore`. New installations follow the system. Upgrades keep your saved time zone. The ledger, daily totals, quota reset times, and quiet hours use the same zone. Presets such as Today roll over at midnight. Manually selected dates stay fixed. JSON exports include the time zone used for filtering. CSV timestamps remain in UTC.

- **Account quotas** come from the official account interface and preserve the returned buckets, window lengths, reset times, and reset credits. Unknown, offline, stale, and actual zero values are shown separately.
- **Local usage** comes from logs and Zstandard archives in `sessions/` and `archived_sessions/`. Request records and changes in legacy totals are supported. Cached and reasoning tokens are not counted twice.
- **Local token total** and the default activity chart use indexed session records in the ledger time zone. The same records supply token breakdowns, costs, sessions, exports, budgets and the bubble.
- **Official usage** is available from the activity chart's source selector. The signed-in Codex CLI fetches `account/usage/read` once per shared account, with an in-memory cache. The chart uses service-reported dates and totals, including explicit zeros. Account and date filters apply to this view. Instance, project, model, speed and source filters apply to local records. The line connects the dates with records.
- **Estimated API costs** use rates for the date of usage. The official bill determines actual charges. The ledger lists unpriced usage with model, reason, date, and token count. Add prices in System Settings when you have applicable rates.
- **Task alerts** come from observed log events. A manual refresh waits for account queries and incremental indexing. Folders sharing an account do not add independent quota.
- **Request detection.** DragonGirl matches local desktop notifications to a conversation name through a read-only lookup. A matching answer, a matching operation ending, the end of the turn, or the next turn clears the reminder. If an approval lacks a matching result, you can dismiss it manually. Opening a notification keeps the reminder. Dismissing it never answers or approves anything. The list lives in memory for the current run. Restarting does not replay older notifications. Suppressed notifications, incompatible logs, and missing names or request IDs can prevent an alert. DragonGirl never shows question text or commands or guesses from how long a command takes.

### User data folders

| System | Location |
| --- | --- |
| Windows | `%APPDATA%\Codex DragonGirl\${tick} |
| macOS | `~/Library/Application Support/Codex DragonGirl/` |
| Linux | `~/.config/Codex DragonGirl/`, or the corresponding `XDG_CONFIG_HOME` directory |

The folder holds `preferences.json`, `settings.json`, `usage.sqlite`, quota snapshots, and local character and sound files. Imported WAV clips and names live in `sound-library/`. Copy that folder with `settings.json` to migrate clips and event assignments. The index stores statistical fields. It excludes conversation text, answers, and tool output. Releases contain no personal account, conversation, or database files.

Quota and official usage checks run with plugins disabled in DragonGirl’s own Codex CLI processes. Each account folder has a separate connection. DragonGirl keeps up to two connections open between refreshes and runs at most four read-only query processes at a time. It closes connections on inactivity, when you hide the folder, or when you quit. Your Codex plugin settings stay unchanged.

DragonGirl leaves original session logs intact. The official CLI can refresh its own login cache. Keep your user data folder through upgrades. Deleting it clears DragonGirl's settings and ledger.
