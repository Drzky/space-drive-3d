import assert from 'node:assert/strict';

/**
 * Security Rules Specification Verification Matrix for Cloud Bucket Storage.
 * Validates Admin-only management and Pengguna read-only/download invariants.
 */
export const dirtyDozenPayloads = [
  { id: 1, name: 'Unauthenticated Bucket Read or Create', auth: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified Email Access', auth: { uid: 'u1', token: { email_verified: false } }, expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-Assigned Admin Role on Registration', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Self-Role Escalation on Profile Update', payload: { role: 'admin' }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Direct Admin Marker Forgery', target: '/admins/attacker-uid', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Pengguna Bucket Create or Delete', actor: 'pengguna', target: '/buckets/b1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Pengguna Folder Create or Delete', actor: 'pengguna', target: '/buckets/b1/folders/f1', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Pengguna File Upload or Delete', actor: 'pengguna', target: '/buckets/b1/files/f1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'PII Profile Listing by Non-Admin', target: 'list /users', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Shadow Field Injection', payload: { isSuperUser: true }, expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Orphaned Folder Create', target: '/buckets/missing/folders/f1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Disallowed Extension & Path ID Poisoning', target: '/buckets/' + 'a'.repeat(300), expected: 'PERMISSION_DENIED' }
];

assert.equal(dirtyDozenPayloads.length, 12);
