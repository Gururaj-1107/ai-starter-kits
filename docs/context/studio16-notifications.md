# Activity and storage

Local worker/community-preview.mjs loads migrations through 0017_discussions.sql into disposable storage. A future release requires the schema before enabling DISCUSSIONS_ENABLED with DB and the existing showcase flags. Review alert trigger effects on existing writes and follower fan-out before a production rollout. The REST handler uses the signed-in identity, same-origin verified writes, validation and rate limiting.

The bell groups recent events. Open /community/?activity=1 for preferences, unread filtering, blocked or muted handles and reviewer controls. Replies, mentions, resolutions, comments, follows, stars, reviews and publications are in-app only. Latest 200 per recipient. No background email or push service. A visible tab checks periodically and after local changes. Mutes filter discussion content and activity. Blocks also restrict direct discussion interaction. These controls cannot make a public post private.

For regressions use two isolated sample sessions and an admin. Confirm a guest cannot read the inbox, self actions do not notify and a removed answer is absent from search.
