// npm run uso [dias] -> numeros de uso do jogo. So le o banco: nao muda nada.
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { raiz } from './configurar.ts'
import { numeros } from './numeros.ts'

const dias = Number(process.argv[2] ?? 7)
if (!Number.isInteger(dias) || dias < 1) console.log('Uso: npm run uso [dias]')
else {
  const db = new DatabaseSync(join(resolve(process.env.FOOT98_DADOS ?? join(raiz, 'dados')), 'foot98.db'), { readOnly: true })
  console.log(numeros(db, Date.now(), dias))
  db.close()
}
