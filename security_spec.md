# Security Specification — BUILD & BLAST Firestore Rules

## 1. Data Invariants
1. A `/users/{userId}` document may only be created, read, or updated by the authenticated user whose `request.auth.uid == userId` and `email_verified == true`.
2. A `/users/{userId}` document must never store PII fields (email, phone, address) and must strictly contain only `uid`, `displayName`, `avatarId`, `wins`, `matchesPlayed`, and `updatedAt`.
3. A `/leaderboard/{entryId}` document may only be created or updated by the authenticated owner whose `request.auth.uid == entryId`, with `wins <= matchesPlayed` and server timestamp `updatedAt == request.time`.
4. Leaderboard queries (`list`) must explicitly constrain `resource.data.isPublic == true`.
5. No client may delete user profiles or leaderboard entries, and no unknown shadow fields are permitted.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/user123`.
2. Spoofed `uid` on `/users/user123` create (`uid: "victim"` while `request.auth.uid == "user123"`).
3. Shadow field injection on `/users/user123` (`isAdmin: true`).
4. Oversized `displayName` string (> 32 chars) on `/users/user123`.
5. Invalid `avatarId` enum (`"hacker_bot"`) on `/users/user123`.
6. Client-forged timestamp (`updatedAt: "2020-01-01T00:00:00Z"`) instead of `request.time`.
7. Cross-user update on `/leaderboard/victimUid` by `attackerUid`.
8. Impossible stat inflation on `/leaderboard/user123` (`wins: 50, matchesPlayed: 1`).
9. Negative stat values (`wins: -5`) on `/leaderboard/user123`.
10. Document ID poisoning (`/users/a...1500chars`).
11. Unverified email account attempting write (`email_verified: false`).
12. Deleting `/leaderboard/user123`.
