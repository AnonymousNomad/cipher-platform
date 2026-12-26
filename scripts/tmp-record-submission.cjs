const fs = require('node:fs');
const rec = {
  recorded_at: new Date().toISOString(),
  event: 'MiniMax DPP M4 Real-World Engineering Challenge - entry submitted',
  public_post: 'https://x.com/Nomadic_labsTX/status/2135591541334765990',
  public_post_published_utc: '2026-12-23T04:21:15.000Z',
  public_post_thread_posts: 9,
  form: 'https://docs.google.com/forms/d/e/1FAIpQLSdl8903M-NT5LmRFoeyz3ZvbwJ5hHhdrpmIrhKYlqPenDzKuw/viewform',
  form_result_text: 'Thanks for sharing your M4 coding story! We have received your entry. Please keep the post public while we review it.',
  email_used: 'grey_daimon@outlook.com',
  minimax_code_uid: null,
  other_links: [
    'https://github.com/AnonymousNomad/cipher-platform/tree/feature/plum-circuit-r5-hands',
    'https://github.com/AnonymousNomad/cipher-platform/blob/feature/plum-circuit-r5-hands/docs/contest/M4_ENGINEERING_RECORD.md',
    'https://github.com/AnonymousNomad/cipher-platform/commit/0cb357d461c8e8d49c8cda0e516c20bd30e47926',
    'https://github.com/AnonymousNomad/cipher-platform/commit/60f98ae71c3c6fb28df41663094ed8ea177b58bb'
  ],
  repo_head_at_submission: '60f98ae71c3c6fb28df41663094ed8ea177b58bb',
  suite_at_submission: '1,727 tests / 1,727 pass / 0 fail (evidence/full-suite-20261222-post-r8-assets3d.log)',
  confirmation_seen: 'Google Forms confirmation page read back in the in-app Browser: received your entry, keep the post public while reviewing',
  submitted_by: 'agent (minimax) on the operator explicit delegation, 2026-12-22 ~22:28 CST while the operator slept',
};
fs.writeFileSync('E:/cipher-platform/evidence/contest-submission-20261222.json', JSON.stringify(rec, null, 2));
console.log('wrote contest-submission-20261222.json');