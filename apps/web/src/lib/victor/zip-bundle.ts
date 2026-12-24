import zlib from 'node:zlib'

export interface ZipEntry {
  path: string
  bytes: Uint8Array
}

const MAX_ZIP_ENTRIES = 120
const MAX_ENTRY_UNCOMPRESSED_BYTES = 5 * 1024 * 1024
const MAX_TOTAL_UNCOMPRESSED_BYTES = 20 * 1024 * 1024

const BLOCKED_ARCHIVE_EXTENSIONS = new Set([
  'exe', 'dll', 'so', 'dylib', 'msi', 'bat', 'cmd', 'ps1', 'vbs', 'scr', 'com', 'zip', 'rar', '7z', 'tar', 'gz',
])

export function sanitizeZipEntryPath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes('\0')) return null
  const normalized = rawPath.replace(/\\/g, '/').trim()
  if (!normalized || normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) {
    return null
  }
  const parts = normalized.split('/').filter(Boolean)
  if (parts.length === 0 || parts.some((p) => p === '..' || p === '.')) {
    return null
  }
  return parts.join('/')
}

/**
 * Minimal, zero-dependency PKZIP reader using Central Directory headers + node:zlib.
 * Enforces zip-slip path validation and zip-bomb decompression limits.
 */
export function extractZipEntries(zipBytes: Uint8Array): ZipEntry[] {
  const buf = Buffer.from(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength)
  // Locate End of Central Directory (EOCD: 0x06054b50) scanning backwards from the end
  let eocdOffset = -1
  const minOffset = Math.max(0, buf.length - 65557)
  for (let i = buf.length - 22; i >= minOffset; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: End of Central Directory signature not found.')
  }

  const totalEntries = buf.readUInt16LE(eocdOffset + 10)
  if (totalEntries > MAX_ZIP_ENTRIES * 2) {
    throw new Error(`Archive contains too many entries (${totalEntries}; max ${MAX_ZIP_ENTRIES * 2}).`)
  }
  const cdOffset = buf.readUInt32LE(eocdOffset + 16)
  const entries: ZipEntry[] = []
  let cursor = cdOffset
  let totalUncompressed = 0

  for (let i = 0; i < totalEntries && entries.length < MAX_ZIP_ENTRIES; i++) {
    if (cursor + 46 > buf.length || buf.readUInt32LE(cursor) !== 0x02014b50) {
      break
    }
    const method = buf.readUInt16LE(cursor + 10)
    const compressedSize = buf.readUInt32LE(cursor + 20)
    const uncompressedSize = buf.readUInt32LE(cursor + 24)
    const fileNameLen = buf.readUInt16LE(cursor + 28)
    const extraLen = buf.readUInt16LE(cursor + 30)
    const commentLen = buf.readUInt16LE(cursor + 32)
    const localHeaderOffset = buf.readUInt32LE(cursor + 42)
    const rawName = buf.toString('utf8', cursor + 46, cursor + 46 + fileNameLen)
    cursor += 46 + fileNameLen + extraLen + commentLen

    // Skip directories and macOS resource forks
    if (rawName.endsWith('/') || rawName.startsWith('__MACOSX/') || rawName.includes('/._')) {
      continue
    }

    const safePath = sanitizeZipEntryPath(rawName)
    if (!safePath) {
      throw new Error(`Unsafe archive entry path rejected: ${rawName}`)
    }

    const ext = safePath.includes('.') ? safePath.split('.').pop()!.toLowerCase() : ''
    if (BLOCKED_ARCHIVE_EXTENSIONS.has(ext)) {
      continue
    }

    if (uncompressedSize > MAX_ENTRY_UNCOMPRESSED_BYTES) {
      throw new Error(`Archive entry "${safePath}" exceeds max allowed size (${MAX_ENTRY_UNCOMPRESSED_BYTES} bytes).`)
    }

    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26)
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
    const dataEnd = dataStart + compressedSize
    if (dataEnd > buf.length) continue

    const compressed = buf.subarray(dataStart, dataEnd)
    let out: Buffer
    if (method === 0) {
      if (compressed.length > MAX_ENTRY_UNCOMPRESSED_BYTES) {
        throw new Error(`Archive entry "${safePath}" exceeds max allowed size.`)
      }
      out = Buffer.from(compressed)
    } else if (method === 8) {
      out = zlib.inflateRawSync(compressed, { maxOutputLength: MAX_ENTRY_UNCOMPRESSED_BYTES })
    } else {
      continue
    }

    totalUncompressed += out.length
    if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw new Error(`Archive total uncompressed size exceeds ${MAX_TOTAL_UNCOMPRESSED_BYTES} bytes.`)
    }

    entries.push({ path: safePath, bytes: new Uint8Array(out) })
  }

  return entries
}

/**
 * Safely extract readable text runs from legacy binary .doc (Word 97-2003) files without executing macros.
 */
export function extractDocText(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const utf16Runs: string[] = []
  let current = ''

  // Scan UTF-16LE runs (common in Word binary Fib/piece tables)
  for (let i = 0; i + 1 < buf.length; i += 2) {
    const code = buf.readUInt16LE(i)
    const isPrintable =
      (code >= 0x20 && code <= 0x7e) || code === 0x09 || code === 0x0a || code === 0x0d
    if (isPrintable) {
      current += String.fromCharCode(code)
    } else {
      if (current.trim().length >= 16) {
        utf16Runs.push(current.trim())
      }
      current = ''
    }
  }
  if (current.trim().length >= 16) utf16Runs.push(current.trim())

  const asciiRuns: string[] = []
  let ascii = ''
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i]
    const isPrintable = (b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d
    if (isPrintable) {
      ascii += String.fromCharCode(b)
    } else {
      if (ascii.trim().length >= 16 && !/^Root Entry|WordDocument|SummaryInformation$/i.test(ascii.trim())) {
        asciiRuns.push(ascii.trim())
      }
      ascii = ''
    }
  }
  if (ascii.trim().length >= 16) asciiRuns.push(ascii.trim())

  const combined = (utf16Runs.join('\n').length >= asciiRuns.join('\n').length ? utf16Runs : asciiRuns)
    .filter((line) => !/^(?:Microsoft Word|Normal\.dotm|Times New Roman|Calibri|Cambria|Root Entry|1Table|0Table|WordDocument|SummaryInformation)$/i.test(line))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  if (!combined || combined.length < 10) {
    throw new Error('Could not extract readable text from .doc file.')
  }
  return combined
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}

/** Extract readable plain text from a .docx archive (word/document.xml). */
export function extractDocxText(bytes: Uint8Array): string {
  const entries = extractZipEntries(bytes)
  const docEntry = entries.find((e) => e.path === 'word/document.xml')
  if (!docEntry) {
    throw new Error('Invalid .docx file: missing word/document.xml')
  }
  const xml = new TextDecoder('utf-8', { fatal: false }).decode(docEntry.bytes)
  const withBreaks = xml
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\s*\/>/g, '\t')
    .replace(/<w:br\s*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
  return decodeXmlEntities(withBreaks)
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Extract readable tabular text from an .xlsx archive (sharedStrings + worksheets). */
export function extractXlsxText(bytes: Uint8Array): string {
  const entries = extractZipEntries(bytes)
  const sharedEntry = entries.find((e) => e.path === 'xl/sharedStrings.xml')
  const sharedStrings: string[] = []
  if (sharedEntry) {
    const sharedXml = new TextDecoder('utf-8', { fatal: false }).decode(sharedEntry.bytes)
    const siMatches = sharedXml.match(/<si\b[\s\S]*?<\/si>/g) ?? []
    for (const si of siMatches) {
      const tMatches = si.match(/<t\b[^>]*>([\s\S]*?)<\/t>/g) ?? []
      const combined = tMatches.map((t) => decodeXmlEntities(t.replace(/<[^>]+>/g, ''))).join('')
      sharedStrings.push(combined)
    }
  }

  const sheets = entries
    .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.path))
    .sort((a, b) => a.path.localeCompare(b.path))

  if (sheets.length === 0) {
    throw new Error('Invalid .xlsx file: no worksheets found.')
  }

  const output: string[] = []
  for (const sheet of sheets) {
    const xml = new TextDecoder('utf-8', { fatal: false }).decode(sheet.bytes)
    const rows = xml.match(/<row\b[\s\S]*?<\/row>/g) ?? []
    const lines: string[] = []
    for (const row of rows) {
      const cells = row.match(/<c\b[\s\S]*?<\/c>/g) ?? []
      const vals: string[] = []
      for (const cell of cells) {
        const isShared = /\bt="s"/.test(cell)
        const vMatch = cell.match(/<v>([\s\S]*?)<\/v>/)
        const inlineMatch = cell.match(/<is>[\s\S]*?<t\b[^>]*>([\s\S]*?)<\/t>[\s\S]*?<\/is>/)
        if (inlineMatch) {
          vals.push(decodeXmlEntities(inlineMatch[1]))
        } else if (vMatch) {
          const raw = vMatch[1]
          if (isShared) {
            const idx = Number(raw)
            vals.push(Number.isFinite(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : raw)
          } else {
            vals.push(raw)
          }
        }
      }
      if (vals.some((v) => v.trim().length > 0)) {
        lines.push(vals.join(' | '))
      }
    }
    if (lines.length > 0) {
      output.push(`[${sheet.path}]\n${lines.join('\n')}`)
    }
  }

  return output.join('\n\n').trim()
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)))
}

function decodePdfHex(hex: string, cmap?: Map<string, string>): string {
  const clean = hex.replace(/\s+/g, '').toUpperCase()
  if (clean.length < 2) return ''

  if (cmap && cmap.size > 0) {
    let mapped = ''
    let hit = false
    // Try 4-hex-digit (2-byte CID) chunks first, then 2-hex-digit
    if (clean.length % 4 === 0) {
      for (let i = 0; i + 3 < clean.length; i += 4) {
        const key = clean.slice(i, i + 4)
        const val = cmap.get(key)
        if (val !== undefined) {
          mapped += val
          hit = true
        }
      }
      if (hit) return mapped
    }
    for (let i = 0; i + 1 < clean.length; i += 2) {
      const key = clean.slice(i, i + 2)
      const val = cmap.get(key)
      if (val !== undefined) {
        mapped += val
        hit = true
      }
    }
    if (hit) return mapped
  }

  const bytes: number[] = []
  for (let i = 0; i + 1 < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16))
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = ''
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1])
    }
    return out
  }
  return bytes.map((b) => (b >= 32 && b <= 255 ? String.fromCharCode(b) : '')).join('')
}

function parseToUnicodeCmap(streamText: string, cmap: Map<string, string>): void {
  // Parse beginbfchar ... endbfchar
  const bfcharBlocks = streamText.match(/beginbfchar([\s\S]*?)endbfchar/g) ?? []
  for (const block of bfcharBlocks) {
    const pairRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g
    let m: RegExpExecArray | null
    while ((m = pairRegex.exec(block)) !== null) {
      const src = m[1].toUpperCase()
      const dstHex = m[2]
      let dst = ''
      for (let i = 0; i + 3 < dstHex.length; i += 4) {
        dst += String.fromCharCode(parseInt(dstHex.slice(i, i + 4), 16))
      }
      if (!dst && dstHex.length === 2) {
        dst = String.fromCharCode(parseInt(dstHex, 16))
      }
      if (dst) cmap.set(src, dst)
    }
  }

  // Parse beginbfrange ... endbfrange
  const bfrangeBlocks = streamText.match(/beginbfrange([\s\S]*?)endbfrange/g) ?? []
  for (const block of bfrangeBlocks) {
    const rangeRegex = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g
    let m: RegExpExecArray | null
    while ((m = rangeRegex.exec(block)) !== null) {
      const start = parseInt(m[1], 16)
      const end = parseInt(m[2], 16)
      let dst = parseInt(m[3], 16)
      const pad = m[1].length
      if (end - start <= 512) {
        for (let code = start; code <= end; code++, dst++) {
          cmap.set(code.toString(16).toUpperCase().padStart(pad, '0'), String.fromCharCode(dst))
        }
      }
    }
  }
}

function extractTextOperators(streamText: string, cmap?: Map<string, string>): string {
  const parts: string[] = []
  const tokenRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")|\[([\s\S]*?)\]\s*TJ|<([0-9a-fA-F\s]+)>\s*Tj/g
  let match: RegExpExecArray | null
  while ((match = tokenRegex.exec(streamText)) !== null) {
    if (match[1] !== undefined) {
      parts.push(unescapePdfLiteral(match[1]))
    } else if (match[2] !== undefined) {
      const inner = match[2]
      const innerRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)|<([0-9a-fA-F\s]+)>/g
      let im: RegExpExecArray | null
      let chunk = ''
      while ((im = innerRegex.exec(inner)) !== null) {
        if (im[1] !== undefined) chunk += unescapePdfLiteral(im[1])
        else if (im[2] !== undefined) chunk += decodePdfHex(im[2], cmap)
      }
      if (chunk) parts.push(chunk)
    } else if (match[3] !== undefined) {
      const decoded = decodePdfHex(match[3], cmap)
      if (decoded) parts.push(decoded)
    }
  }
  return parts.join(' ').replace(/\s{2,}/g, ' ').trim()
}

/**
 * Extract readable text from PDF files, including zlib/FlateDecode compressed content streams & ToUnicode CMaps.
 */
export function extractPdfText(bytes: Uint8Array): string {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const latin = buf.toString('latin1')
  const decompressedStreams: string[] = []
  const cmap = new Map<string, string>()

  const streamToken = 'stream'
  const endToken = 'endstream'
  let pos = 0
  while (pos < latin.length) {
    const startIdx = latin.indexOf(streamToken, pos)
    if (startIdx === -1) break
    let dataStart = startIdx + streamToken.length
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1

    const endIdx = latin.indexOf(endToken, dataStart)
    if (endIdx === -1) break

    const rawStream = buf.subarray(dataStart, endIdx)
    let decodedStream = ''
    try {
      decodedStream = zlib.inflateSync(rawStream).toString('latin1')
    } catch {
      try {
        decodedStream = zlib.inflateRawSync(rawStream).toString('latin1')
      } catch {
        decodedStream = rawStream.toString('latin1')
      }
    }

    if (decodedStream.includes('beginbfchar') || decodedStream.includes('beginbfrange')) {
      parseToUnicodeCmap(decodedStream, cmap)
    }
    if (decodedStream.includes('Tj') || decodedStream.includes('TJ')) {
      decompressedStreams.push(decodedStream)
    }
    pos = endIdx + endToken.length
  }

  const extractedChunks = decompressedStreams
    .map((s) => extractTextOperators(s, cmap))
    .filter((t) => t.length > 0)

  if (extractedChunks.length > 0) {
    return extractedChunks.join('\n').trim()
  }

  return extractTextOperators(latin, cmap).trim()
}

/**
 * Extract the first embedded JPEG image from a scanned/image-only PDF so Vision models can read it.
 */
export function extractPdfFirstJpegBase64(bytes: Uint8Array): string | null {
  const buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const soi = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff]))
  if (soi === -1) return null
  const eoi = buf.indexOf(Buffer.from([0xff, 0xd9]), soi + 3)
  if (eoi === -1) return null
  const jpegSlice = buf.subarray(soi, eoi + 2)
  if (jpegSlice.length < 500 || jpegSlice.length > 4_000_000) return null
  return jpegSlice.toString('base64')
}
