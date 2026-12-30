# Studio 21 database

Migration 0020 adds round and issue JSON fields with legacy defaults plus private status events. Submit increments round. Pending decisions require the round and archive checksum. Only the creator and reviewer can load private submission history. Never run remote migrations during integration.

The private GET detail returns recent events with per-round checklists. Creator and admin lists include recent status notifications, filtered by account and role. Submission and decision payloads use the existing v1 paths. Pending decisions now require round and sha256. Old open submissions start at round 0. Old clients must refresh. Issue IDs are server-generated. Updates guard the current state in SQL and a trigger appends history atomically. No source archives are copied into D1.

Apply 0020_creator_review.sql to local fixtures after 0019. A future release must migrate its own D1 before enabling the new Worker. Keep production publication, storage bindings and OAuth changes separate.
