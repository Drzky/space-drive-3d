Security Specification: Cloud Bucket Storage (Admin Management & Read-Only Pengguna)
1. Data Invariants
Admin-Only Management Invariant: Only verified administrators (isAdmin(), bootstrapped via drosadi768@gmail.com or trusted /admins/{uid} marker) can create, update, or delete buckets, folders, files, file chunks, or manage user roles.
Pengguna Read-Only & Download Invariant: Verified users (role == 'pengguna') have real-time read access (get/list) to /buckets, /folders, /files, and /chunks for previewing and downloading documents, and are strictly denied all write/update/delete operations on storage resources.
Privilege Escalation Prevention Invariant: Non-admin users can only create /users/{uid} with role == 'pengguna' and cannot promote themselves to 'admin' or write /admins/{uid}.
PII Directory Isolation Invariant: Listing /users is strictly restricted to isAdmin(); non-admin users can only read their own /users/{uid} document.
Relational Parent & Temporal Integrity Invariant: All folders, files, and chunks require an existing parent /buckets/{bucketId} and server timestamps (request.time), and hasOnly() rejects unknown shadow fields.
2. The "Dirty Dozen" Adversarial Payloads
Unauthenticated Bucket Read/Create: request.auth == null -> PERMISSION_DENIED
Unverified Email Bucket Read/Create: request.auth.token.email_verified == false -> PERMISSION_DENIED
Self-Assigned Admin Role on Registration: non-admin creates /users/{uid} with role: "admin" -> PERMISSION_DENIED
Self-Role Escalation on Profile Update: pengguna updates own /users/{uid} role: "admin" -> PERMISSION_DENIED
Direct Admin Marker Forgery: non-admin writes /admins/{uid} -> PERMISSION_DENIED
Pengguna Bucket Create/Delete: pengguna attempts to create or delete /buckets/{bucketId} -> PERMISSION_DENIED
Pengguna Folder Create/Delete: pengguna attempts to create or delete /buckets/{b}/folders/{f} -> PERMISSION_DENIED
Pengguna File Upload/Delete: pengguna attempts to create or delete /buckets/{b}/files/{f} -> PERMISSION_DENIED
PII Profile Listing by Non-Admin: pengguna lists /users -> PERMISSION_DENIED
Shadow Field Injection: Extra field isSuperUser: true on user, bucket, or file -> PERMISSION_DENIED
Orphaned Folder/File/Chunk Create: creating /buckets/missing/folders/f1 -> PERMISSION_DENIED
Disallowed File Extension / Path Variable ID Poisoning: extension: "exe" or 400-char document ID -> PERMISSION_DENIED