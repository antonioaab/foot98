// Antes de cada comando do Claude Code: barra push na main, push forcado e leitura de segredo pelo
// terminal. E uma cerca contra engano, nao contra quem quer pular: quem vale e a protecao no GitHub.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const { tool_input: entrada = {}, cwd = process.cwd() } = JSON.parse(readFileSync(0, 'utf8'))
const comando = String(entrada.command ?? '')
const barrar = (motivo) => { console.error(`Barrado: ${motivo}`); process.exit(2) }

const branch = () => {
  try { return execFileSync('git', ['branch', '--show-current'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
}

// um pedaco por comando: "git add . && git push origin x" vira dois
for (const pedaco of comando.split(/&&|\|\||[;|\n]/)) {
  const palavras = pedaco.trim().split(/\s+/).map((p) => p.replace(/^['"]|['"]$/g, ''))
  const git = palavras.indexOf('git'), push = palavras.indexOf('push')
  if (git < 0 || push < git) continue
  const resto = palavras.slice(push + 1)
  if (resto.some((p) => /^(--force(-with-lease)?(=.*)?|-[a-zA-Z]*f[a-zA-Z]*|\+.+)$/.test(p))) barrar('push forçado apaga histórico.')
  if (resto.some((p) => p === '--all' || p === '--mirror')) barrar('esse push inclui a main.')
  const refs = resto.filter((p) => !p.startsWith('-')).slice(1) // o primeiro e o remoto
  if (refs.some((r) => /(^|:)(refs\/heads\/)?main$/.test(r))) barrar('push direto na main. Abra um PR.')
  if ((!refs.length || refs.includes('HEAD')) && branch() === 'main') barrar('você está na main. Crie um branch e abra um PR.')
}

// copiar o exemplo para comecar e permitido
const semExemplo = comando.replace(/cp +config\.exemplo\.env +config\.env/g, '')
if (/config\.env(?![\w.])|(^|[\s/'"=<])\.env(\.\w+)?(?![\w.])|\.ssh\/|\.pem\b|foot98\.db\b/.test(semExemplo)) barrar('o comando toca em arquivo com segredo ou dado de gente.')
