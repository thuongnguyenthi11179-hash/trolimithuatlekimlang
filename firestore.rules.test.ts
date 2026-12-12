/**
 * Firestore Security Rules Verification Spec ("Dirty Dozen" Adversarial Payloads)
 * Reference test suite matching security_spec.md invariants.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Unauthenticated Submission Create',
    auth: null,
    path: '/submissions/sub_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified Email Submission Create',
    auth: { uid: 'student_1', email_verified: false },
    path: '/submissions/sub_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Identity Spoofing (ownerId mismatch)',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { ownerId: 'student_2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Self-Confirmation Privilege Escalation',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { ownerId: 'student_1', status: 'teacher_confirmed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow Field Injection (isAdmin: true)',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { ownerId: 'student_1', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Score Out-of-Range Poisoning',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { ownerId: 'student_1', scoreTotal: 99, scoreContentIdeas: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Consent Bypass (hasImageConsent=false with image payload)',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { ownerId: 'student_1', hasImageConsent: false, thumbnailDataUrl: 'data:image/jpeg;base64,abc' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. ID Poisoning (invalid characters)',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub$bad',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Client Timestamp Forgery',
    auth: { uid: 'student_1', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Non-Owner Submission Read Scraping',
    auth: { uid: 'student_2', email_verified: true },
    path: '/submissions/sub_001',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Student Gallery Forgery',
    auth: { uid: 'student_1', email_verified: true },
    path: '/gallery/gal_001',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Teacher Role Self-Escalation',
    auth: { uid: 'student_1', email_verified: true },
    path: '/teachers/student_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
];
