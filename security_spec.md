# Security Specification: Cloud Bucket Storage (Pure Firebase & Per-Account Privacy)

## 1. Data Invariants
1. **Strict Per-Account Privacy Invariant**: Every `UserProfile`, `StorageBucket`, `StorageFolder`, and `StorageFile` belongs exclusively to `ownerId == request.auth.uid` (or `userId == request.auth.uid`). No account can read, list, create, update, or delete another account's buckets, folders, files, or profile.
2. **Firebase Storage Path Isolation Invariant**: Every file uploaded to Firebase Storage must reside strictly under `/vault/{request.auth.uid}/...`, and `storage.rules` restricts read, write, and delete operations to `request.auth.uid == userId` with `email_verified == true` and max size 50 MB (`52428800` bytes).
3. **Relational Parent Invariant**: A `StorageFolder` or `StorageFile` cannot exist without an existing parent `StorageBucket` at `/buckets/{bucketId}` owned by `request.auth.uid`.
4. **Temporal & Schema Integrity Invariant**: All `createdAt` and `updatedAt` timestamps must match `request.time` on creation (`createdAt` is immutable on update), and unknown shadow fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Bucket Create**: `request.auth == null` -> `PERMISSION_DENIED`
2. **Unverified Email Bucket Create**: `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`
3. **Cross-Account Profile Read**: User B calls `get /users/{userA}` -> `PERMISSION_DENIED`
4. **Profile Directory Listing**: Any user calls `list /users` -> `PERMISSION_DENIED`
5. **Cross-Account Bucket Snooping**: User B calls `get` or `list` on User A's `/buckets/{bucketId}` -> `PERMISSION_DENIED`
6. **Cross-Account File Read/Delete**: User B attempts `get` or `delete` on User A's `/buckets/{b}/files/{f}` -> `PERMISSION_DENIED`
7. **Storage Path Hijack**: User A attempts to write Firestore file metadata with `storagePath: "vault/other-uid/..."` -> `PERMISSION_DENIED`
8. **Firebase Storage Bucket Cross-Read**: User B requests `/vault/{userA}/...` in Firebase Storage -> `PERMISSION_DENIED`
9. **Shadow Field Injection**: Extra field `isAdmin: true` on user, bucket, or file -> `PERMISSION_DENIED`
10. **Orphaned Folder/File Create**: Creating `/buckets/missing/folders/f1` -> `PERMISSION_DENIED`
11. **Disallowed File Extension & Size/Timestamp Forgery**: `extension: "exe"`, `sizeBytes: 999999999`, or fake `createdAt` -> `PERMISSION_DENIED`
12. **Path Variable ID Poisoning**: 400-char document ID or invalid characters -> `PERMISSION_DENIED`
