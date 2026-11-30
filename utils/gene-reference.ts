import { GENES_DB } from './genes-db'

export const GENE_ALIASES: Record<string, string[]> = {
  川普白化: ['Tremper', 'Tremper Albino', '川白'],
  貝爾白化: ['Bell', 'Bell Albino'],
  雨水白化: ['Rainwater', 'Rainwater Albino', 'Las Vegas'],
  日蝕: ['Eclipse'],
  暴風雪: ['Blizzard'],
  莫菲無紋: ['Murphy Patternless'],
  慾望黑眼: ['NDBE'],
  超級巨人: ['Super Giant', 'Giant'],
  WY: ['白黃', 'White and Yellow', 'White & Yellow', 'White&Yellows'],
  奧本雪花: ['TUG Snow'],
  寶石雪花: ['Gem Snow'],
  謎: ['Enigma'],
  馬克雪花: ['Mack Snow', 'Super Snow'],
  檸檬霜: ['Lemon Frost'],
  土匪: ['Bandit'],
  反直線: ['Reverse Stripe'],
  '直線 (豹紋)': ['Stripe'],
  亂紋: ['Jungle'],
  高黃: ['High Yellow'],
  橘化: ['Tangerine'],
  黑夜: ['Black Night'],
  薰衣草: ['Lavender'],
  蠟筆: ['Pastel'],
  '直線(肥尾)': ['Stripe'],
  幽靈: ['Ghost'],
  祖魯: ['Zulu'],
  無紋: ['Patternless'],
  焦糖: ['Caramel'],
  橘白: ['橘白化', 'Amelanistic', 'Amel'],
  奧利奧: ['Oreo'],
  零: ['Zero'],
  立可白: ['Whiteout', 'White Out', 'LKB']
}
const normalize = (value: string) =>
  value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s&()\-]/g, '')
export function geneMatchesQuery(name: string, query: string) {
  const key = normalize(query)
  return [name, ...(GENE_ALIASES[name] || [])].some((value) => normalize(value).includes(key))
}
export function geneReferenceLink(tag: string, species: string) {
  const groups = GENES_DB[species as keyof typeof GENES_DB]
  if (!groups) return undefined
  const key = normalize(tag)
  const name = Object.values(groups)
    .flat()
    .find((name) => [name, ...(GENE_ALIASES[name] || [])].some((value) => normalize(value) === key))
  return name ? `/genes/${encodeURIComponent(name)}` : undefined
}
