import assert from 'node:assert/strict';

/**
 * Security Rules Specification Verification Matrix for Cloud Bucket Storage.
 * Validates strict per-account privacy across Firestore and Firebase Storage.
 */
export const dirtyDozenPayloads = [
  { id: 1, name: 'Unauthenticated Bucket Create', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Bucket Create', auth: { uid: 'u1', token: { email_verified: false } }, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-Account Profile Read', target: '/users/victim-uid', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Profile Directory Listing', target: 'list /users', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-Account Bucket Snooping', target: '/buckets/other-user-bucket', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Cross-Account File Create or Read', target: '/buckets/victim-bucket/files/file1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Storage Path Prefix Hijack', payload: { storagePath: 'vault/other-uid/bucket/doc.pdf' }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Firebase Storage Cross-Account Access', target: 'storage:/vault/victim-uid/file.pdf', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Shadow Field Injection', payload: { isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Orphaned Folder Create', target: '/buckets/missing/folders/f1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Disallowed File Extension & Timestamp Forgery', payload: { extension: 'exe', createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Path Variable ID Poisoning', target: '/buckets/' + 'a'.repeat(300), expected: 'PERMISSION_DENIED' }
];

assert.equal(dirtyDozenPayloads.length, 12);
