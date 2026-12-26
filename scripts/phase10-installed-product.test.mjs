import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inspectAcceptanceProduct, certificationSource } from './phase10-installed-product.mjs';

test('a candidate installed tree that differs from the expected artifact is refused before startup', () => {
  const product = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-installed-product-'));
  fs.writeFileSync(path.join(product, 'one-file.txt'), 'known fixture bytes\n', 'utf8');
  const expected = '0'.repeat(64);
  assert.throws(
    () => inspectAcceptanceProduct(product, expected),
    (error) => {
      assert.equal(error.message, 'ACCEPTANCE_PRODUCT_HASH_MISMATCH');
      assert.equal(error.fields.product_root, product);
      assert.equal(error.fields.expected_artifact_sha256, expected);
      assert.match(error.fields.product_tree_sha256, /^[0-9a-f]{64}$/);
      assert.notEqual(error.fields.product_tree_sha256, expected);
      assert.equal(error.fields.product_matches_artifact, false);
      return true;
    },
  );
});

test('the acceptance certification source is explicit when supplied and otherwise preserves the default', () => {
  assert.equal(
    certificationSource({ CIPHER_ACCEPTANCE_MODEL_CERTIFICATIONS: 'E:/evidence/model-certifications.json' }),
    'E:/evidence/model-certifications.json',
  );
  assert.equal(certificationSource({}), 'E:/CipherHome/state/model-certifications.json');
});
