# Firestore Security Specification — Arabicksa Smart Platform

## 1. Data Invariants
1. **Default Deny**: Any unmatched collection path is denied read and write by default.
2. **Verified Identity & Anti-Spoofing**: All authenticated write paths require `request.auth != null && request.auth.token.email_verified == true`. Admin checks require `saidkolchi@gmail.com` with `email_verified == true` or verified existence in `/admins/{uid}`.
3. **Zero Privilege Escalation**: Users creating `/user_profiles/{uid}` may only choose `'learner'`, `'parent'`, or `'teacher'` (never `'admin'`), and cannot mutate `role` or `uid` on update unless they are a verified Admin.
4. **PII Isolation**: `/user_profiles/{uid}` contains `email` and parental linkage; `get` is strictly limited to `request.auth.uid == userId || isAdmin()`, and `list` is restricted to `isAdmin()`.
5. **Learner Ownership & Parental Data Control**: `/learner_progress/{uid}` and `/activity_logs/{logId}` allow read/delete by the learner (`uid`) or linked parent (`parentUid`) or Admin, enabling COPPA-style full deletion of a child's learning records. Audio recordings are never stored in Firestore (`retainAudioRecordings` defaults to `false`).
6. **Public Non-PII Platform Config**: `/platform_settings/global` exposes non-sensitive pricing, trial duration, and feature flags for read, while writes are strictly Admin-only.
7. **ElevenLabs Clips & Chunks Preserved**: Existing invariants for `/elevenlabs_clips/{clipId}`, `/chunks/{chunkId}`, and `/admins/{adminUid}` remain strictly enforced.
8. **Temporal, Size & Array Bounds**: `createdAt`/`updatedAt` strictly equal `request.time`; every string has `.size()` bounds; every array has `.size() <= MAX` bounds plus first-element type validation when non-empty.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)
1. **Self-Promotion to Admin on Signup**: New user attempts `create` on `/user_profiles/{uid}` with `role: 'admin'` → `PERMISSION_DENIED`.
2. **Role Tampering on Profile Update**: Existing `'learner'` attempts `update` on `/user_profiles/{uid}` changing `role` to `'teacher'` or `'admin'` → `PERMISSION_DENIED`.
3. **PII Blanket Read / Scrape**: Signed-in user A attempts `get` on `/user_profiles/{userB}` or `list` on `/user_profiles` → `PERMISSION_DENIED`.
4. **Unverified Admin Email Spoof**: User with `email: 'saidkolchi@gmail.com'` and `email_verified: false` attempts Admin write on `/platform_settings/global` → `PERMISSION_DENIED`.
5. **Shadow Field Injection on Learner Progress**: User attempts `create` on `/learner_progress/{uid}` with extra field `subscriptionTier: 'premium_yearly'` → `PERMISSION_DENIED` (blocked by `hasOnly`).
6. **ID Poisoning**: Request uses oversized or slash-containing `{userId}` or `{logId}` → `PERMISSION_DENIED` (blocked by `isValidId`).
7. **Oversized Array Exhaustion**: User attempts `update` on `/learner_progress/{uid}` with 500 `difficultWords` → `PERMISSION_DENIED`.
8. **Activity Log Tampering**: User attempts `update` on `/activity_logs/{logId}` to inflate `score` → `PERMISSION_DENIED` (`allow update: if false`).
9. **Impersonated Activity Log**: User A attempts `create` on `/activity_logs/{logId}` with `uid: userB` → `PERMISSION_DENIED`.
10. **Non-Admin Settings Manipulation**: Teacher or Parent attempts `update` on `/platform_settings/global` to set `monthlyPriceSar: 0` → `PERMISSION_DENIED`.
11. **Client Timestamp Forgery**: User attempts `create` on `/user_profiles/{uid}` with backdated `createdAt` instead of `request.time` → `PERMISSION_DENIED`.
12. **Unauthorized Child Data Deletion**: Unrelated user attempts `delete` on `/learner_progress/{childUid}` where `parentUid != request.auth.uid` → `PERMISSION_DENIED`.
