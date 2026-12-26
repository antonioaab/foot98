// A cerca do Claude Code (.claude/hooks/guarda.mjs): o que ela barra e o que deixa passar.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const guarda = join(import.meta.dirname, '..', '.claude', 'hooks', 'guarda.mjs')
const repositorio = (branch: string) => {
  const pasta = mkdtempSync(join(tmpdir(), 'guarda-'))
  execFileSync('git', ['init', '-q', '-b', branch, pasta])
  return pasta
}
const naMain = repositorio('main'), noBranch = repositorio('minha-mudanca')
const barra = (command: string, cwd = noBranch) => spawnSync(process.execPath, [guarda], { input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd }) }).status === 2

test('barra push na main, push forcado e leitura de segredo', () => {
  for (const c of ['git push origin main', 'git push -u origin HEAD:main', 'git add . && git push origin refs/heads/main', 'git push --force origin x', 'git push -f', 'git push origin +x', 'git push --all', 'cat config.env', 'grep SMTP ./config.env', 'cp config.env /tmp/x', 'source .env', 'cat ~/.ssh/id_ed25519']) assert.ok(barra(c), c)
  for (const c of ['git push', 'git push origin HEAD', 'git push origin']) assert.ok(barra(c, naMain), c)
})

test('deixa passar o trabalho normal', () => {
  for (const c of ['git push -u origin minha-mudanca', 'git push', 'git push origin HEAD', 'git log main', 'git merge main', 'npm test', 'cp config.exemplo.env config.env', 'cat config.exemplo.env', 'node -e "process.env.HOME"']) assert.ok(!barra(c), c)
})
