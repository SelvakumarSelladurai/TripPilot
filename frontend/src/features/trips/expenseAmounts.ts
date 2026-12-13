export const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
export const money = (paise: number) => currency.format(paise / 100)

export function hundredths(text: string) {
  if (!/^[0-9]{1,12}([.][0-9]{1,2})?$/.test(text)) return NaN
  const [whole, fraction = ''] = text.split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}
