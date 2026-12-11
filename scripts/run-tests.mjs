#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import url from 'node:url'

const __dirname = path.dirname(url.fileURLToPath(import.meta.url))
const root = path.resolve(__dirname, '..')
const testsDir = path.join(root, 'tests')
const files = fs.readdirSync(testsDir)
    .filter(name => name.endsWith('.test.mjs'))
    .sort()
    .map(name => path.join('tests', name))

if (!files.length) {
    console.error('No *.test.mjs files found under tests/')
    process.exit(1)
}

const result = spawnSync(
    process.execPath,
    ['--experimental-transform-types', '--test', ...files],
    { cwd: root, stdio: 'inherit' },
)

process.exit(result.status ?? 1)
