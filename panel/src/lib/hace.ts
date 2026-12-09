/** «ahora», «hace 12 min», «hace 3 h», «hace 2 d» */
export function hace(ms: number) {
  const min = Math.floor((Date.now() - ms) / 60_000)
  if (min < 1) return 'ahora'
  if (min < 60) return `hace ${min} min`
  if (min < 1440) return `hace ${Math.floor(min / 60)} h`
  return `hace ${Math.floor(min / 1440)} d`
}
