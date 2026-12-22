export type SituacaoGtin = { ok: true } | { ok: false; motivo: string }

/** Dígito verificador: pesos 3 e 1 alternados a partir da direita. Recebe o código sem o dígito. */
export function digitoGtin(corpo: string): number {
  let soma = 0
  for (let i = 0; i < corpo.length; i++) soma += Number(corpo[corpo.length - 1 - i]) * (i % 2 === 0 ? 3 : 1)
  return (10 - (soma % 10)) % 10
}

export function conferirGtin(texto: string | null): SituacaoGtin {
  const g = (texto ?? '').trim()
  if (!g) return { ok: false, motivo: 'Sem GTIN' }
  if (!/^\d+$/.test(g)) return { ok: false, motivo: 'GTIN só tem números' }
  if (![8, 12, 13, 14].includes(g.length)) return { ok: false, motivo: `GTIN com ${g.length} dígitos` }
  if (/^0+$/.test(g)) return { ok: false, motivo: 'GTIN zerado' }
  const dv = digitoGtin(g.slice(0, -1))
  if (dv !== Number(g.at(-1))) return { ok: false, motivo: `Dígito do GTIN deveria ser ${dv}` }
  // Faixas reservadas para uso dentro da loja: o dígito fecha, mas o canal recusa.
  const prefixo = g.padStart(14, '0').slice(1, 4)
  const interno = g.length === 8 ? /^[02]/.test(g) : /^(2\d\d|02\d|04\d)$/.test(prefixo)
  return interno ? { ok: false, motivo: 'GTIN de uso interno' } : { ok: true }
}

/** GTIN-12 e GTIN-13 com zero à esquerda são o mesmo código. */
export const mesmoGtin = (a: string | null, b: string | null) =>
  conferirGtin(a).ok && conferirGtin(b).ok && a!.trim().padStart(14, '0') === b!.trim().padStart(14, '0')
