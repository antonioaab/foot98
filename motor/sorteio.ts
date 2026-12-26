/** Sorteio com semente (sfc32): a mesma semente repete a mesma rodada. */
export class Sorteio {
  #a = 0; #b = 0; #c = 0; #d = 1

  /** De uma semente ou de um estado guardado, para continuar do mesmo ponto. */
  constructor(semente: string | number[]) {
    if (typeof semente !== 'string') { [this.#a, this.#b, this.#c, this.#d] = semente; return }
    // xmur3: espalha o texto da semente em tres numeros
    let h = 1779033703 ^ semente.length
    for (const letra of semente) {
      h = Math.imul(h ^ letra.codePointAt(0)!, 3432918353)
      h = (h << 13) | (h >>> 19)
    }
    const proximo = () => {
      h = Math.imul(h ^ (h >>> 16), 2246822507)
      h = Math.imul(h ^ (h >>> 13), 3266489909)
      return (h ^= h >>> 16) >>> 0
    }
    this.#a = proximo(); this.#b = proximo(); this.#c = proximo()
    for (let i = 0; i < 12; i++) this.real()
  }

  get estado(): number[] { return [this.#a, this.#b, this.#c, this.#d] }

  /** [0, 1) */
  real(): number {
    const t = (((this.#a + this.#b) | 0) + this.#d) | 0
    this.#d = (this.#d + 1) | 0
    this.#a = this.#b ^ (this.#b >>> 9)
    this.#b = (this.#c + (this.#c << 3)) | 0
    this.#c = (this.#c << 21) | (this.#c >>> 11)
    this.#c = (this.#c + t) | 0
    return (t >>> 0) / 4294967296
  }

  /** inteiro de min a max, incluindo os dois */
  entre(min: number, max: number): number {
    return min + Math.floor(this.real() * (max - min + 1))
  }

  chance(p: number): boolean {
    return this.real() < p
  }

  um<T>(lista: readonly T[]): T {
    return lista[Math.floor(this.real() * lista.length)]
  }

  /** escolhe um item com probabilidade proporcional ao peso */
  peso<T>(lista: readonly T[], peso: (item: T) => number): T {
    let resto = this.real() * lista.reduce((s, x) => s + peso(x), 0)
    for (const x of lista) if ((resto -= peso(x)) < 0) return x
    return lista[lista.length - 1]
  }

  embaralhar<T>(lista: readonly T[]): T[] {
    const l = [...lista]
    for (let i = l.length - 1; i > 0; i--) {
      const j = this.entre(0, i)
      ;[l[i], l[j]] = [l[j], l[i]]
    }
    return l
  }
}
