const fs = require('fs');
const zlib = require('zlib');

function extractZipEntry(buffer, targetName) {
  // Locate End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid DOCX archive: EOCD not found.');
  }

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  const end = centralDirOffset + centralDirSize;

  let offset = centralDirOffset;
  while (offset < end && offset + 46 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;

    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);

    const entryName = buffer.toString('utf8', offset + 46, offset + 46 + nameLen);
    offset += 46 + nameLen + extraLen + commentLen;

    if (entryName !== targetName) continue;

    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid local file header in DOCX.');
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedSlice = buffer.subarray(dataStart, dataStart + compressedSize);

    if (method === 0) return compressedSlice;
    if (method === 8) return zlib.inflateRawSync(compressedSlice);
    throw new Error(`Unsupported compression method: ${method}`);
  }

  return null;
}

function decodeXmlEntities(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function extractParagraphText(pXml) {
  const parts = [];
  const tokenRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br\s*\/>/g;
  let m;
  while ((m = tokenRegex.exec(pXml)) !== null) {
    if (m[1] !== undefined) {
      parts.push(decodeXmlEntities(m[1]));
    } else if (m[0].startsWith('<w:tab')) {
      parts.push('  ');
    } else {
      parts.push('\n');
    }
  }
  return parts.join('').replace(/\s+\n/g, '\n').trim();
}

function parseDocxBlocks(filePath) {
  const buffer = fs.readFileSync(filePath);
  const xmlBuf = extractZipEntry(buffer, 'word/document.xml');
  if (!xmlBuf) {
    throw new Error('word/document.xml not found in DOCX file.');
  }

  const xml = xmlBuf.toString('utf8');
  const bodyMatch = xml.match(/<w:body[^>]*>([\s\S]*)<\/w:body>/);
  const body = bodyMatch ? bodyMatch[1] : xml;

  const blocks = [];
  let pos = 0;

  while (pos < body.length) {
    const nextP = body.indexOf('<w:p', pos);
    const nextTbl = body.indexOf('<w:tbl', pos);
    if (nextP === -1 && nextTbl === -1) break;

    if (nextTbl !== -1 && (nextP === -1 || nextTbl < nextP)) {
      const endTbl = body.indexOf('</w:tbl>', nextTbl);
      if (endTbl === -1) break;
      const tblXml = body.slice(nextTbl, endTbl + 8);
      pos = endTbl + 8;

      const rows = [];
      const rowMatches = tblXml.matchAll(/<w:tr\b[^>]*>([\s\S]*?)<\/w:tr>/g);
      for (const rm of rowMatches) {
        const cells = [];
        const cellMatches = rm[1].matchAll(/<w:tc\b[^>]*>([\s\S]*?)<\/w:tc>/g);
        for (const cm of cellMatches) {
          const pTexts = [];
          const pMatches = cm[1].matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g);
          for (const pm of pMatches) {
            const t = extractParagraphText(pm[1]);
            if (t) pTexts.push(t);
          }
          cells.push(pTexts.join('\n'));
        }
        if (cells.length) rows.push(cells);
      }
      if (rows.length) {
        blocks.push({ kind: 'table', rows });
      }
    } else {
      // Ensure tag boundary (<w:p> or <w:p ...>)
      const charAfter = body[nextP + 4];
      if (charAfter !== '>' && charAfter !== ' ' && charAfter !== '\t' && charAfter !== '\n' && charAfter !== '\r') {
        pos = nextP + 4;
        continue;
      }
      const selfClose = body.indexOf('/>', nextP);
      const openEnd = body.indexOf('>', nextP);
      const closeP = body.indexOf('</w:p>', nextP);

      if (selfClose !== -1 && selfClose < openEnd + 1) {
        pos = selfClose + 2;
        continue;
      }
      if (closeP === -1) break;

      const pXml = body.slice(openEnd + 1, closeP);
      pos = closeP + 6;
      const text = extractParagraphText(pXml);
      if (text) {
        const isHeading = /<w:pStyle\s+w:val="(?:Heading|Title|Subtitle)/i.test(pXml);
        blocks.push({ kind: isHeading ? 'heading' : 'paragraph', text });
      }
    }
  }

  return blocks;
}

module.exports = { parseDocxBlocks };
