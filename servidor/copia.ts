// npm run copia [pasta] -> copia inteira do banco, com o servidor ligado; guarda as 30 ultimas, ate 6 GB no total
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { abrirBanco, raiz } from './configurar.ts'

const pasta = resolve(process.argv[2] ?? join(raiz, 'backups'))
mkdirSync(pasta, { recursive: true, mode: 0o700 })
const arquivo = join(pasta, `foot98-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.db`)
const banco = abrirBanco()
banco.copiar(arquivo)
banco.fechar()
let soma = 0
readdirSync(pasta).filter((f) => /^foot98-[\dT-]+\.db$/.test(f)).sort().reverse().forEach((f, i) => {
  soma += statSync(join(pasta, f)).size
  if (i >= 30 || (i >= 3 && soma > 6e9)) rmSync(join(pasta, f))
})
console.log(arquivo)
