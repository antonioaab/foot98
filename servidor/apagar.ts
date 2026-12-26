// npm run apagar <e-mail ou celular> [sim]  -> apaga os dados de quem pediu para sair. Sem o "sim", so mostra de quem e.
// Faca uma copia do banco antes, e fora de uma rodada ao vivo.
import { abrirBanco } from './configurar.ts'
import { celular, email, novaChave } from './contas.ts'

const [, , login = '', sim] = process.argv
const banco = abrirBanco(), conta = login ? banco.contaPor((login.includes('@') ? email(login) : celular(login))!) : null
if (!conta) console.log('Não há conta com esse e-mail ou celular.')
else {
  const ligas = banco.daConta(conta.id)
  console.log(`${conta.nome}, conta ${conta.id}, em ${ligas.length} ${ligas.length === 1 ? 'liga' : 'ligas'}.`)
  if (sim !== 'sim') console.log('Para apagar de vez, repita com "sim" no fim.')
  else if (ligas.some((t) => banco.aoVivo(t.codigo))) console.log('Há uma rodada ao vivo numa liga desta conta. Espere acabar.')
  else { banco.esquecerConta(conta.id, `Técnico ${conta.id}`, `${novaChave()}.${novaChave()}`); console.log('Dados apagados. O clube segue na liga, sem ninguém por trás.') }
}
banco.fechar()
