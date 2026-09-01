// Moneytool stores and computes everything in USD (that's what the price
// APIs return). These helpers convert only at the display layer — for a
// "≈ $X CAD" figure alongside the real USD numbers.

export function convertAmount(usdValue, currency, rate) {
  if (usdValue === null || usdValue === undefined) return null
  if (currency === 'USD' || !rate) return usdValue
  return usdValue * rate
}

export function formatMoney(value, currency = 'USD') {
  if (value === null || value === undefined) return '—'
  return value.toLocaleString('en-US', { style: 'currency', currency })
}

export function formatConverted(usdValue, currency, rate) {
  return formatMoney(convertAmount(usdValue, currency, rate), currency)
}
