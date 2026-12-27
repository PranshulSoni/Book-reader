import { strToU8, zipSync } from 'fflate'

const words = 'The lamp was lit before the rain came and nobody in the house had thought to ask who lit it. '

/** A small three-chapter EPUB. `extra` is placed in chapter one. */
export function makeEpub({ title = 'The Lamp', extra = '', files = {} as Record<string, string> } = {}): Buffer {
  const chapter = (n: number) => `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>c${n}</title></head><body>
<h1>Chapter ${n}</h1>${n === 1 ? extra : ''}
${Array.from({ length: 40 }, (_, i) => `<p>Paragraph ${n}.${i + 1}. ${words.repeat(4)}</p>`).join('\n')}
</body></html>`
  const ids = [1, 2, 3]
  const entries: Record<string, string> = {
    'META-INF/container.xml': `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    'book.opf': `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${title}</dc:identifier><dc:title>${title}</dc:title><dc:creator>Test Author</dc:creator><dc:language>en</dc:language></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${ids.map((n) => `<item id="c${n}" href="c${n}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${ids.map((n) => `<itemref idref="c${n}"/>`).join('')}</spine></package>`,
    'nav.xhtml': `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${ids.map((n) => `<li><a href="c${n}.xhtml">Chapter ${n}</a></li>`).join('')}</ol></nav></body></html>`,
    ...Object.fromEntries(ids.map((n) => [`c${n}.xhtml`, chapter(n)])),
    ...files,
  }
  return Buffer.from(
    zipSync({
      mimetype: [strToU8('application/epub+zip'), { level: 0 }],
      ...Object.fromEntries(Object.entries(entries).map(([name, body]) => [name, strToU8(body)])),
    }),
  )
}
