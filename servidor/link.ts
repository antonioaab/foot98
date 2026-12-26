// npm run link senha <login>    -> link de uma hora para a pessoa trocar a senha
import { abrirBanco, url } from './configurar.ts'
import { Contas } from './contas.ts'
import { Convites } from './convites.ts'

const [, , tipo, login] = process.argv
const banco = abrirBanco(), convites = new Convites(banco, url)
if (tipo === 'senha' && login) {
  const r = new Contas(banco).redefinicao(login)
  console.log(r ? `Para ${r.conta.nome}:\n${convites.link('senha', r.chave)}` : 'Não há conta com esse e-mail ou celular.')
} else console.log('Uso: npm run link senha <e-mail ou celular>')
banco.fechar()
