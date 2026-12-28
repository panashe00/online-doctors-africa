import { LocalFieldCipher } from './field-cipher';

describe('field envelope encryption', () => {
  test('round trips without exposing plaintext and uses fresh randomness', () => {
    const cipher = new LocalFieldCipher(Buffer.alloc(32, 7));
    const first = cipher.encrypt('clinical secret', 'note:1');
    expect(first).not.toContain('clinical secret');
    expect(cipher.encrypt('clinical secret', 'note:1')).not.toBe(first);
    expect(cipher.decrypt(first, 'note:1')).toBe('clinical secret');
  });
  test('rejects a different context and altered ciphertext', () => {
    const cipher = new LocalFieldCipher(Buffer.alloc(32, 7));
    const encrypted = cipher.encrypt('clinical secret', 'note:1');
    expect(() => cipher.decrypt(encrypted, 'note:2')).toThrow();
    const envelope = JSON.parse(encrypted);
    envelope.tag = Buffer.alloc(16).toString('base64');
    expect(() => cipher.decrypt(JSON.stringify(envelope), 'note:1')).toThrow();
  });
});
