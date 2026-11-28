export function evaluateYen(expression) {
  const source = expression.replace(/\s+/g,'').replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/−/g,'-')
  const tokens = source.match(/\d+(?:[.,]\d+)*|[+*/()-]/g) ?? []
  if (!tokens.length || tokens.join('') !== source || tokens.length > 70) throw new Error('Operación incompleta')
  let index = 0
  const peek = () => tokens[index]
  const next = () => tokens[index++]
  function atom() {
    const token = next()
    if (token === '+' || token === '-') return (token === '-' ? -1 : 1) * atom()
    if (token === '(') {
      const value = sum()
      if (next() !== ')') throw new Error('Falta cerrar un paréntesis')
      return value
    }
    if (!token || !/^\d/.test(token)) throw new Error('Falta un número')
    const normalized = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(token) ? token.replaceAll('.','') : token
    const value = Number(normalized.replace(',','.'))
    if (!Number.isFinite(value)) throw new Error('Número inválido')
    return value
  }
  function product() {
    let value = atom()
    while (peek() === '*' || peek() === '/') {
      const op = next()
      const operand = atom()
      if (op === '/' && operand === 0) throw new Error('No se puede dividir por cero')
      value = op === '*' ? value * operand : value / operand
    }
    return value
  }
  function sum() {
    let value = product()
    while (peek() === '+' || peek() === '-') {
      const op = next()
      const operand = product()
      value = op === '+' ? value + operand : value - operand
    }
    return value
  }
  const result = sum()
  if (index !== tokens.length || !Number.isFinite(result) || Math.abs(result) > 1000000000) throw new Error('Revisa la operación')
  return result
}
