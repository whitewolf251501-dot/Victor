import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { discoverRepoSkills, executeRegisteredSkill } from '../src/lib/victor/skill-engine';

function buildStoredZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const dataBytes = enc.encode(f.content);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + 22);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}

describe('Victor Reusable Skill Discovery & Execution Engine', () => {
  it('discovers all 7 registered SKILL.md skills including unpdf', () => {
    const skills = discoverRepoSkills();
    const names = skills.map((s) => s.name);
    for (const expected of [
      'unpdf',
      'docx-reader',
      'xlsx-analyzer',
      'csv-analyzer',
      'web-research',
      'email-composer',
      'task-manager',
    ]) {
      assert.ok(names.includes(expected), `Missing discovered skill: ${expected}`);
    }
    const unpdf = skills.find((s) => s.name === 'unpdf')!;
    assert.equal(unpdf.version, '1.0.0');
    assert.ok(unpdf.triggers.includes('pdf'));
    assert.ok(unpdf.tools.includes('vic.knowledge.ingest'));
    assert.ok(unpdf.hasTestCases);
  });

  it('executes unpdf, docx-reader, xlsx-analyzer, and csv-analyzer on real document payloads', async () => {
    // 1. Real minimal PDF
    const pdfPayload = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /Contents 4 0 R >> endobj
4 0 obj << /Length 55 >> stream
BT /F1 12 Tf 72 720 Td (Victor UNPDF Skill Verification) Tj ET
endstream endobj
trailer << /Root 1 0 R >>
%%EOF`;
    const unpdfRes = await executeRegisteredSkill({
      skillName: 'unpdf',
      filename: 'test.pdf',
      bytes: new TextEncoder().encode(pdfPayload),
    });
    assert.equal(unpdfRes.ok, true);
    assert.equal(unpdfRes.skill, 'unpdf');
    assert.match(String(unpdfRes.output?.text), /Victor UNPDF Skill Verification/);

    // 2. Real DOCX ZIP payload
    const docxBytes = buildStoredZip([
      {
        name: 'word/document.xml',
        content: '<w:document><w:body><w:p><w:r><w:t>Victor DOCX Skill Verification</w:t></w:r></w:p></w:body></w:document>',
      },
    ]);
    const docxRes = await executeRegisteredSkill({
      skillName: 'docx-reader',
      filename: 'notes.docx',
      bytes: docxBytes,
    });
    assert.equal(docxRes.ok, true);
    assert.match(String(docxRes.output?.text), /Victor DOCX Skill Verification/);

    // 3. Real XLSX ZIP payload
    const xlsxBytes = buildStoredZip([
      { name: 'xl/sharedStrings.xml', content: '<sst><si><t>VictorXlsxMetric</t></si></sst>' },
      { name: 'xl/worksheets/sheet1.xml', content: '<worksheet><sheetData><row><c t="s"><v>0</v></c></row></sheetData></worksheet>' },
    ]);
    const xlsxRes = await executeRegisteredSkill({
      skillName: 'xlsx-analyzer',
      filename: 'metrics.xlsx',
      bytes: xlsxBytes,
    });
    assert.equal(xlsxRes.ok, true);
    assert.match(String(xlsxRes.output?.text), /VictorXlsxMetric/);

    // 4. Real CSV payload
    const csvRes = await executeRegisteredSkill({
      skillName: 'csv-analyzer',
      filename: 'metrics.csv',
      bytes: new TextEncoder().encode('name,value\nlatency,1300'),
    });
    assert.equal(csvRes.ok, true);
    assert.match(String(csvRes.output?.text), /latency,1300/);
  });

  it('enforces L3 approval gate on email-composer, input validation on task-manager, and fail-closed provider checks', async () => {
    const emailNoApproval = await executeRegisteredSkill({
      skillName: 'email-composer',
      recipient: 'test@example.com',
      subject: 'Hello',
    });
    assert.equal(emailNoApproval.ok, false);
    assert.equal(emailNoApproval.status, 'approval_required');

    const webNoKey = await executeRegisteredSkill({
      skillName: 'web-research',
      query: 'Victor test',
    });
    assert.equal(webNoKey.ok, false);
    assert.equal(webNoKey.status, 'blocked');

    const taskMissingTitle = await executeRegisteredSkill({
      skillName: 'task-manager',
      title: '   ',
    });
    assert.equal(taskMissingTitle.ok, false);
    assert.equal(taskMissingTitle.status, 'error');

    // task-manager MUST fail closed without real DB context (never fabricate ok: true)
    const taskNoDb = await executeRegisteredSkill({
      skillName: 'task-manager',
      title: 'Verify physical phone alarms',
    });
    assert.equal(taskNoDb.ok, false);
    assert.equal(taskNoDb.status, 'error');
  });
});
