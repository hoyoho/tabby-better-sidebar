import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import url from 'node:url'
import { createRequire } from 'node:module'
import ts from 'typescript'

const require = createRequire(import.meta.url)
const srcDir = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'src')

function loadTs (file) {
    const cache = new Map()
    function load (modulePath) {
        if (cache.has(modulePath)) return cache.get(modulePath)
        const source = fs.readFileSync(modulePath, 'utf8')
        const { outputText } = ts.transpileModule(source, {
            compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
        })
        const mod = { exports: {} }
        cache.set(modulePath, mod.exports)
        const localRequire = id => {
            if (id.startsWith('./') || id.startsWith('../')) {
                const resolved = path.resolve(path.dirname(modulePath), id)
                if (fs.existsSync(resolved + '.ts')) return load(resolved + '.ts')
            }
            return require(id)
        }
        // eslint-disable-next-line no-new-func
        new Function('exports', 'require', 'module', outputText)(mod.exports, localRequire, mod)
        return mod.exports
    }
    return load(path.join(srcDir, file))
}

const { buildPayload, parsePayload } = loadTs('groupShare.ts')

function sshGroup (options = {}, id = 'p1') {
    return {
        id: 'g1',
        name: 'Prod',
        profiles: [
            {
                id,
                name: 'Web',
                type: 'ssh',
                options: {
                    host: 'example.com',
                    port: 22,
                    user: 'alice',
                    cwd: '/home/alice/app',
                    rememberCwd: true,
                    term: 'xterm-256color',
                    ...options,
                },
            },
        ],
    }
}

test('groupShare keeps cwd, rememberCwd and term at secrets level and strips cwd at credentials level', () => {
    const group = sshGroup()
    const secrets = buildPayload(group, [group], 'secrets')
    assert.equal(secrets.group.profiles[0].options.cwd, '/home/alice/app')
    assert.equal(secrets.group.profiles[0].options.rememberCwd, true)
    assert.equal(secrets.group.profiles[0].options.term, 'xterm-256color')

    const creds = buildPayload(group, [group], 'credentials')
    assert.equal('cwd' in creds.group.profiles[0].options, false)
    assert.equal(creds.group.profiles[0].options.rememberCwd, true)
    assert.equal(creds.group.profiles[0].options.term, 'xterm-256color')
    assert.equal(creds.removed.credentials, 2) // user + cwd
})

test('groupShare carries notes only at secrets level and caps pasted note length', () => {
    const group = sshGroup()
    const longNote = 'x'.repeat(25000)

    const secrets = buildPayload(group, [group], 'secrets', { p1: longNote })
    assert.equal(secrets.group.profiles[0].note.length, 20000)

    const creds = buildPayload(group, [group], 'credentials', { p1: 'private memo' })
    assert.equal(creds.group.profiles[0].note, undefined)

    const reparsedSecrets = parsePayload(JSON.stringify(secrets))
    assert.equal(reparsedSecrets.payload.group.profiles[0].note.length, 20000)

    // Hand-edited credentials payload carrying a note must still lose it on parse.
    const tampered = { ...creds, group: { ...creds.group, profiles: [{ ...creds.group.profiles[0], note: 'leaked' }] } }
    const reparsedCreds = parsePayload(JSON.stringify(tampered))
    assert.equal(reparsedCreds.payload.group.profiles[0].note, undefined)
})
