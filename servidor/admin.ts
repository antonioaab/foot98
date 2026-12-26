import type { Banco, Conta } from './banco.ts'
import { email } from './contas.ts'
import { type Uso, uso } from './numeros.ts'

/**
 * Quem cuida do servidor: a conta com o e-mail de `ADMIN_EMAIL` (config.env) e que abriu o link de
 * confirmacao. Sem a confirmacao, qualquer um se cadastraria com esse e-mail.
 */
export class Admin {
  readonly #email: string | null
  readonly agora: () => number
  /** A conta dos numeros varre os eventos e para o servidor enquanto roda: no maximo uma por minuto. */
  readonly #guardados = new Map<number, Uso>()

  constructor(endereco: string | undefined, agora: () => number = Date.now) {
    let certo: string | null = null
    try { certo = email(endereco) } catch { console.error('ADMIN_EMAIL não é um e-mail: ninguém é administrador.') }
    this.#email = certo
    this.agora = agora
  }

  e(conta: Conta): boolean {
    return this.#email !== null && conta.confirmado && conta.email === this.#email
  }

  uso(banco: Banco, dias: number): Uso {
    const antes = this.#guardados.get(dias)
    if (antes && this.agora() - antes.quando < 60_000) return antes
    const novo = banco.olhar((db) => uso(db, this.agora(), dias))
    this.#guardados.set(dias, novo)
    return novo
  }
}
