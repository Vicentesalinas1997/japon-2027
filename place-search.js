const aliases = {
  'tokio-1-1': 'sensoji asakusa temple',
  'tokio-2-4': 'mirador shibuya observatorio',
  'tokio-3-1': 'teamlab planets team lab',
  'tokio-7-1': 'nact roppongi centro nacional de arte',
  'tokio-8-1': 'studio ghibli totoro mitaka',
  'tokio-12-2': 'warner harry potter hogwarts',
  'kioto-nijo': 'nijo jo nijo castle',
  'kioto-nintendo': 'museo nintendo videojuegos ogura',
  'kioto-toji': 'toji to ji',
  'kioto-kinkaku': 'pabellon dorado kinkakuji',
  'kioto-ginkaku': 'pabellon plateado ginkakuji',
  'kansai-usj': 'usj universal studios japan',
  'kansai-aquarium': 'acuario kaiyukan osaka aquarium'
}
const cityAliases = {tokio:'tokio tokyo',kioto:'kioto kyoto',osaka:'osaka',nara:'nara',kobe:'kobe',minoh:'minoh minoo'}
const normalize = value => String(value ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const words = value => normalize(value).split(' ').filter(Boolean)
const compact = value => value.replaceAll(' ','')
const startsWord = (text, token) => text.startsWith(token) || text.includes(' '+token)

export function findPlaces(places, query, context = () => '') {
  const tokens = words(query)
  if (!tokens.length) return [...places]
  const full = tokens.join(' ')
  const matches = []
  for (const place of places) {
    const name = normalize(place.title)
    const names = compact(name)
    const alternate = normalize(aliases[place.id])
    const tags = normalize([place.category,...(place.otherCategories ?? []),cityAliases[place.dest],place.query,context(place)].join(' '))
    const notes = normalize([place.description,place.address,place.addressJa].join(' '))
    let score = 0
    for (const token of tokens) {
      if (startsWord(name, token)) score += 12
      else if (startsWord(alternate, token)) score += 10
      else if (token.length > 1 && names.includes(token)) score += 8
      else if (startsWord(tags, token)) score += 4
      else if (token.length > 2 && notes.includes(token)) score += 1
      else { score = 0; break }
    }
    if (score) {
      if (name === full || names === compact(full)) score += 24
      else if (startsWord(name, full) || startsWord(alternate, full)) score += 6
      matches.push({place,score})
    }
  }
  return matches.sort((a,b) => b.score-a.score).map(match => match.place)
}
