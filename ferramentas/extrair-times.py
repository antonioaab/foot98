"""Le os times (.EFT) e os juizes (REFEREE.TXE) do pacote do Elifoot 98 e grava motor/times.json e motor/juizes.json.

Uso: python3 -I ferramentas/extrair-times.py <elifoot98.jsdos> motor/times.json motor/juizes.json

Outros elencos, de uma pasta com arquivos .EFT (as selecoes, *-WC.EFT, ficam de fora):
     python3 -I ferramentas/extrair-times.py <pasta> motor/times-99.json

Formato do .EFT: 'EFa', zeros, nome, nome curto, cor da letra e do fundo (4 bytes cada), pais,
nivel (1 a 20), quantidade (2 bytes) e, por jogador, pais, nome e posicao (2 bytes); no fim, o tecnico. Cada texto comeca
pelo tamanho, e cada byte dele vem somado ao byte cifrado anterior (o primeiro, ao tamanho).
Nos .TXE so ha textos, cifrados duas vezes: "Referee" e, depois, "PAI Nome do juiz".
"""
import json, pathlib, sys, zipfile


class Leitor:
    def __init__(self, b):
        self.b = b
        self.p = next(i for i in range(3, len(b)) if b[i])

    def byte(self):
        self.p += 1
        return self.b[self.p - 1]

    def palavra(self):
        return self.byte() + 256 * self.byte()

    def texto(self):
        n = anterior = self.byte()
        cru = self.b[self.p : self.p + n]
        if len(cru) != n:
            raise ValueError("texto cortado")
        self.p += n
        saida = bytearray()
        for c in cru:
            saida.append((c - anterior) % 256)
            anterior = c
        return saida.decode("latin-1").strip()

    def cor(self):
        r, g, b, _ = (self.byte() for _ in range(4))
        return f"#{r:02x}{g:02x}{b:02x}"


def ler(arquivo, b):
    if b[:3] != b"EFa":
        raise ValueError("nao e um .EFT")
    e = Leitor(b)
    t = {"arquivo": arquivo, "nome": e.texto(), "curto": e.texto()}
    letra, fundo = e.cor(), e.cor()
    t["cores"] = [fundo, letra]
    t["pais"], t["nivel"] = e.texto().upper(), e.byte()
    t["jogadores"] = []
    for _ in range(e.palavra()):
        pais, nome = e.texto().upper(), e.texto()
        t["jogadores"].append([nome, "GDMA"[e.palavra() & 255], pais])
    t["tecnico"] = e.texto()
    if e.p != len(b):
        raise ValueError(f"sobraram {len(b) - e.p} bytes")
    return t


def ler_txe(b):
    textos, p = [], 0
    while p < len(b):
        n = b[p]
        s, p = b[p + 1 : p + 1 + n], p + 1 + n
        for _ in range(2):
            s = bytes((c - (s[i - 1] if i else n)) % 256 for i, c in enumerate(s))
        textos.append(s.decode("latin-1"))
    return textos


def gravar_times(times, saida):
    # a ordem do jogo novo: nivel, do maior para o menor, e o nome do arquivo
    times.sort(key=lambda t: (-t["nivel"], t["arquivo"]))
    with open(saida, "w", encoding="utf8") as f:
        f.write("[\n" + ",\n".join(json.dumps(t, ensure_ascii=False, separators=(",", ":")) for t in times) + "\n]\n")
    print(len(times), "times,", sum(len(t["jogadores"]) for t in times), "jogadores")


def da_pasta(pasta, saida):
    arquivos = [p for p in pathlib.Path(pasta).iterdir() if p.suffix.lower() == ".eft" and not p.stem.lower().endswith("-wc")]
    gravar_times([ler(p.name.upper(), p.read_bytes()) for p in arquivos], saida)


def main(pacote, saida, saida_juizes):
    with zipfile.ZipFile(pacote) as z:
        times = [ler(n.rsplit("/", 1)[-1].upper(), z.read(n)) for n in z.namelist() if n.lower().endswith(".eft")]
        titulo, *juizes = ler_txe(z.read(next(n for n in z.namelist() if n.upper().endswith("/REFEREE.TXE"))))
    if titulo != "Referee":
        raise ValueError("nao e a lista de juizes")
    with open(saida_juizes, "w", encoding="utf8") as f:
        f.write("[\n" + ",\n".join(json.dumps([j[:3], j[4:].strip()], ensure_ascii=False) for j in juizes) + "\n]\n")
    print(len(juizes), "juizes")
    gravar_times(times, saida)


if __name__ == "__main__":
    da_pasta(*sys.argv[1:]) if len(sys.argv) == 3 else main(*sys.argv[1:4])
