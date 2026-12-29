// Small, deterministic ZIP and PDF fixtures used only by local tests.
import {deflateRawSync,crc32} from 'node:zlib'

export function word(parts) {
  let offset=0
  const local=[],index=[]
  for(const [key,value] of Object.entries(parts)) {
    const name=Buffer.from(key), bytes=Buffer.from(value)
    const h=Buffer.alloc(30)
    const raw=deflateRawSync(bytes)
    h.writeUInt32LE(0x04034b50)
    h.writeUInt16LE(20,4)
    h.writeUInt16LE(8,8)
    h.writeUInt32LE(crc32(bytes),14)
    h.writeUInt32LE(raw.length,18)
    h.writeUInt32LE(bytes.length,22)
    h.writeUInt16LE(name.length,26)
    const d=Buffer.alloc(46)
    d.writeUInt32LE(0x02014b50)
    d.writeUInt16LE(20,4)
    h.copy(d,6,4,30)
    d.writeUInt32LE(offset,42)
    index.push(d,name)
    local.push(h,name,raw)
    offset+=h.length+name.length+raw.length
  }
  const e=Buffer.alloc(22)
  e.writeUInt32LE(0x06054b50)
  e.writeUInt16LE(index.length/2,8)
  e.writeUInt16LE(index.length/2,10)
  e.writeUInt32LE(Buffer.concat(index).length,12)
  e.writeUInt32LE(offset,16)
  return Buffer.concat([...local,...index,e])
}
export function pdf(empty=false) {
  const page=n=>'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 540 750] /Resources << /Font << /F1 5 0 R >> >> /Contents '+n+' 0 R >>'
  const stream=data=>'<< /Length '+data.length+' >>\nstream\n'+data+'\nendstream'
  const cmap='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /TestUnicode def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n3 beginbfchar\n<58> <0218>\n<59> <021B>\n<5A> <0103>\nendbfchar\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend'
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    page(6),page(7),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding /ToUnicode 8 0 R >>',
    stream(empty?'q Q':'BT /F1 13 Tf 40 650 Td (Roadmap Q4) Tj ET'),
    stream(empty?'q Q':'BT /F1 13 Tf 40 650 Td (XedinYZ) Tj ET'),
    stream(cmap)
  ]
  let wire='%PDF-1.6\n',offsets=''
  for (const [i,o] of objects.entries()) {
    offsets+=String(wire.length).padStart(10,'0')+' 00000 n \n'
    wire+=(i+1)+' 0 obj\n'+o+'\nendobj\n'
  }
  const n=objects.length+1
  return Buffer.from(wire+'xref\n0 '+n+'\n0000000000 65535 f \n'+offsets+'trailer\n<< /Size '+n+' /Root 1 0 R >>\nstartxref\n'+wire.length+'\n%%EOF\n')
}
