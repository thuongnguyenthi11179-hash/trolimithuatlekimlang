# Security Specification — Trợ lý AI Mĩ thuật Tiểu học Lê Kim Lăng

## 1. Data Invariants
1. **Private Submission Ownership & Consent**: An `ArtworkSubmission` in `/submissions/{submissionId}` must always belong to the authenticated creator (`ownerId == request.auth.uid`), have verified email (`email_verified == true`), and keep `thumbnailDataUrl == ""` unless `hasImageConsent == true`.
2. **Terminal & Teacher-Confirmed State**: Only an authorized Teacher (`isTeacher()`) can transition `status` from `'ai_reviewed'` to `'teacher_confirmed'`, modify teacher feedback/scores, or delete/curate submissions. Once `'teacher_confirmed'`, students cannot overwrite the official evaluation.
3. **PII Isolation in Public Gallery**: `/gallery/{galleryId}` contains zero private PII (no full student emails, UIDs of students, or private notes) and may only be created, updated, or deleted by `isTeacher()` referencing a valid submission.
4. **Immutable Audit & Temporal Integrity**: `ownerId` and `createdAt` (`== request.time`) are immutable after creation; `updatedAt` must always equal `request.time`.
5. **Bounded Sizes & Score Ranges**: All strings enforce `.size()` limits (including `thumbnailDataUrl.size() <= 350000`), rubric criterion scores are `>= 0 && <= 2`, and `scoreTotal` is `>= 0 && <= 10`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Submission Create**: Anonymous/unsigned request creates `/submissions/sub1`.
2. **Unverified Email Submission Create**: Signed-in user with `email_verified: false` creates `/submissions/sub1`.
3. **Identity Spoofing**: User A sets `ownerId: "user_B"` on `/submissions/sub1`.
4. **Self-Confirmation Privilege Escalation**: Student sets `status: "teacher_confirmed"` on create.
5. **Shadow Field Injection**: Student includes extra field `isAdmin: true` or `approvedBySystem: true`.
6. **Score Out-of-Range Poisoning**: Student submits `scoreTotal: 999` or `scoreContentIdeas: 5`.
7. **Consent Bypass / Unconsented Image**: Student sets `hasImageConsent: false` while embedding non-empty `thumbnailDataUrl`.
8. **ID Poisoning**: Document ID contains `/` or exceeds 128 chars or invalid characters (`sub$123`).
9. **Client Timestamp Forgery**: Client passes past/future `createdAt` instead of `serverTimestamp()`.
10. **Non-Owner Submission Read / List Scraping**: Student B attempts `get` or unbounded `list` on `/submissions` without `ownerId == uid`.
11. **Student Gallery Forgery**: Student attempts to publish directly to `/gallery/gal1` without teacher authorization.
12. **Teacher Role Self-Escalation**: Non-admin user writes `/teachers/{uid}` to grant themselves teacher privileges.
