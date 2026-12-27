// Writes the sample book used by the iPhone simulator test.
import { writeFileSync } from 'node:fs'
import { makeEpub } from './epub.ts'

writeFileSync(process.argv[2], makeEpub())
