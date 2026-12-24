import test from 'node:test';
import assert from 'node:assert/strict';
import { extractDocText, extractZipEntries, sanitizeZipEntryPath } from '../../src/lib/victor/zip-bundle';

function buildStoreZip(entries: { name: string; content: string }[]): Uint8Array {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.content, 'utf8');

    const local = Buffer.alloc(30 + nameBuf.length + dataBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8); // STORE
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(local, 30);
    dataBuf.copy(local, 30 + nameBuf.length);
    localParts.push(local);

    const cd = Buffer.alloc(46 + nameBuf.length);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 10); // STORE
    cd.writeUInt32LE(dataBuf.length, 20);
    cd.writeUInt32LE(dataBuf.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    nameBuf.copy(cd, 46);
    cdParts.push(cd);

    offset += local.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return new Uint8Array(Buffer.concat([...localParts, cdBuf, eocd]));
}

test('sanitizeZipEntryPath blocks zip-slip traversal and absolute paths', () => {
  assert.equal(sanitizeZipEntryPath('../../etc/passwd'), null);
  assert.equal(sanitizeZipEntryPath('/etc/passwd'), null);
  assert.equal(sanitizeZipEntryPath('C:\\Windows\\System32\\cmd.exe'), null);
  assert.equal(sanitizeZipEntryPath('docs/notes.md'), 'docs/notes.md');
});

test('extractZipEntries rejects zip-slip archives and skips executables', () => {
  const maliciousZip = buildStoreZip([{ name: '../evil.txt', content: 'pwned' }]);
  assert.throws(() => extractZipEntries(maliciousZip), /Unsafe archive entry path/);

  const mixedZip = buildStoreZip([
    { name: 'notes/readme.md', content: 'Hello Victor' },
    { name: 'malware.exe', content: 'MZ' },
  ]);
  const extracted = extractZipEntries(mixedZip);
  assert.equal(extracted.length, 1);
  assert.equal(extracted[0].path, 'notes/readme.md');
});

test('extractDocText safely extracts readable text from legacy binary .doc content', () => {
  const sampleText = 'Victor Personal Companion Architecture Specification Document';
  const utf16 = Buffer.from(sampleText, 'utf16le');
  const padded = Buffer.concat([Buffer.alloc(32, 0), utf16, Buffer.alloc(32, 0)]);
  const extracted = extractDocText(new Uint8Array(padded));
  assert.ok(extracted.includes('Victor Personal Companion Architecture Specification Document'));
});
