const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEmail, validatePassword, validateName } = require('../validators');

test('email validator accepts a complete address and rejects malformed input', () => {
  assert.equal(validateEmail('student@example.edu'), null);
  assert.ok(validateEmail('student@'));
  assert.ok(validateEmail('no-at-sign.example.edu'));
});

test('password validator accepts a strong password and reports missing requirements', () => {
  assert.deepEqual(validatePassword('Abcd@1234'), []);
  assert.ok(validatePassword('abcd1234').length > 0);
});

test('name validator accepts supported punctuation but rejects digits', () => {
  assert.equal(validateName("O'Neil-Smith"), null);
  assert.ok(validateName('Student 42'));
});
