import type { Product, SalesDataset } from '../types'
import { buildRollups } from './productMix'
import type { Year } from './storage'

type Def = {
  name: string
  division: string
  category: string
  sub: string
  price: number
  qty: number
  doublesRate?: number
}

const spirit = (name: string, qty: number, price: number, doublesRate: number): Def => ({
  name,
  division: 'Wet',
  category: 'Spirits',
  sub: 'Spirits Sample',
  price,
  qty,
  doublesRate,
})
const simple = (name: string, division: string, category: string, sub: string, qty: number, price: number): Def => ({
  name,
  division,
  category,
  sub,
  qty,
  price,
})

// Entirely invented catalogue and numbers — only here to show the page layout before real CSVs are uploaded.
const CATALOGUE: Def[] = [
  spirit('Sample Vodka', 9200, 4.6, 0.58),
  spirit('Sample Gin', 8100, 4.9, 0.55),
  spirit('Sample White Rum', 6400, 4.4, 0.6),
  spirit('Sample Spiced Rum', 5900, 4.7, 0.52),
  spirit('Sample Whisky', 3300, 5.2, 0.47),
  spirit('Sample Bourbon', 2800, 5.3, 0.5),
  spirit('Sample Tequila', 2500, 5.5, 0.44),
  spirit('Sample Brandy', 900, 5.1, 0.35),
  simple('Sample Lager', 'Wet', 'Beer/Cider', 'Draught', 21000, 4.2),
  simple('Sample Pale Ale', 'Wet', 'Beer/Cider', 'Draught', 9800, 4.6),
  simple('Sample Cider', 'Wet', 'Beer/Cider', 'Draught', 8700, 4.4),
  simple('Sample Stout', 'Wet', 'Beer/Cider', 'Draught', 4300, 4.8),
  simple('Sample Bottled Lager', 'Wet', 'Beer/Cider', 'Bottles', 6200, 3.9),
  simple('Sample Red Wine', 'Wet', 'Wine', 'Wine Glass', 3100, 5.4),
  simple('Sample White Wine', 'Wet', 'Wine', 'Wine Glass', 3600, 5.2),
  simple('Sample Prosecco', 'Wet', 'Wine', 'Sparkling', 2400, 5.9),
  simple('Sample Coffee Liqueur', 'Wet', 'Liqueur/Fortified', 'Liqueur', 2700, 4.1),
  simple('Sample Orange Liqueur', 'Wet', 'Liqueur/Fortified', 'Liqueur', 1500, 4.3),
  simple('Sample Fruit Shot', 'Wet', 'Shooters/Bombs', 'Shooters', 9600, 2.4),
  simple('Sample Cream Shot', 'Wet', 'Shooters/Bombs', 'Shooters', 5200, 2.6),
  simple('Olmeca Sample Shot', 'Wet', 'Spirits', 'Spirits Agave', 3100, 3.2),
  simple('Sample Paddle Sticks', 'Other', 'Other Misc', 'Trigger Buttons', 2900, 0),
  simple('Sample Cola', 'Wet', 'Softs', 'Mixers', 23000, 0.6),
  simple('Sample Lemonade', 'Wet', 'Softs', 'Mixers', 16000, 0.6),
  simple('Sample Energy Drink', 'Wet', 'Softs', 'Mixers', 4600, 2.4),
  simple('Sample Sour Cocktail', 'Wet', 'Cocktails', 'Cocktail List', 3400, 7.8),
  simple('Sample Martini Cocktail', 'Wet', 'Cocktails', 'Cocktail List', 2900, 8.4),
  simple('Sample Fizz Cocktail', 'Wet', 'Cocktails', 'Cocktail List', 2200, 8.1),
  simple('Sample Spritz', 'Wet', 'Cocktails', 'Cocktail List', 1900, 7.6),
  simple('Sample BuzzBallz', 'Wet', 'Beer/Cider', 'Beer/Cider Packaged', 4200, 3.4),
  simple('Sample Hooch Blue', 'Wet', 'Beer/Cider', 'Beer/Cider Packaged', 3800, 3.5),
  simple('Sample Brunch Strips', 'Food', 'Food Dishes', 'Food Brunch', 2400, 8.1),
  simple('Sample Brunch Box', 'Food', 'Food Dishes', 'Food Brunch', 1500, 9.4),
  simple('Sample Brunch Platter', 'Food', 'Food Dishes', 'Food Brunch', 1100, 8.6),
  simple('Sample Brunch £29', 'Wet', 'Wet Misc', 'Brunch Revenue', 2800, 24.2),
  simple('Sample Brunch £39', 'Wet', 'Wet Misc', 'Brunch Revenue', 1900, 32.5),
  simple('Sample Berry Jug', 'Wet', 'Cocktails', 'Cocktail Sharers', 2900, 0.4),
  simple('Sample Fizz Jug', 'Wet', 'Cocktails', 'Cocktail Sharers', 1700, 0.3),
  simple('Sample Summer Sharer', 'Wet', 'Cocktails', 'Cocktail Sharers', 1200, 0.2),
  simple('Sample Burger', 'Food', 'Food Dishes', 'Mains', 5400, 9.8),
  simple('Sample Chicken Wings', 'Food', 'Food Dishes', 'Sharing', 7300, 7.4),
  simple('Sample Fries', 'Food', 'Food Dishes', 'Sides', 8800, 3.8),
  simple('Sample Nachos', 'Food', 'Food Dishes', 'Sharing', 3900, 8.2),
  simple('Sample Pizza', 'Food', 'Food Dishes', 'Mains', 2600, 10.6),
]

function rng(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function makeSampleDataset(year: Year): SalesDataset {
  const rand = rng(year * 7919)
  const growth = year === 2026 ? 1.04 : 1
  const defs = [...CATALOGUE]
  if (year === 2026) defs.push(simple('Sample Door Ticket', 'Door', 'Door', 'Ticketing', 12, 320))

  const products: Product[] = defs.map((d, i) => {
    const qty = Math.max(1, Math.round(d.qty * growth * (0.85 + rand() * 0.3)))
    const rate = d.doublesRate == null ? null : Math.min(0.9, d.doublesRate + (year === 2026 ? 0.04 : 0) + (rand() - 0.5) * 0.06)
    const portions =
      rate == null
        ? [{ portion: 'Standard', quantitySold: qty, netValueOfSales: Math.round(qty * d.price * 100) / 100 }]
        : [
            {
              portion: 'Standard',
              quantitySold: Math.round(qty * (1 - rate)),
              netValueOfSales: Math.round(qty * (1 - rate) * d.price * 100) / 100,
            },
            {
              portion: 'Double',
              quantitySold: Math.round(qty * rate),
              netValueOfSales: Math.round(qty * rate * d.price * 1.8 * 100) / 100,
            },
          ]
    const net = Math.round(portions.reduce((s, p) => s + p.netValueOfSales, 0) * 100) / 100
    const q = portions.reduce((s, p) => s + p.quantitySold, 0)
    return {
      id: `s${i + 1}`,
      productName: d.name,
      division: d.division,
      category: d.category,
      subCategory: d.sub,
      quantitySold: q,
      netValueOfSales: net,
      grossSales: net,
      discount: 0,
      valueOfSales: net,
      tax: 0,
      promotion: 0,
      portions,
      avgNetPerUnit: q ? Math.round((net / q) * 100) / 100 : 0,
    }
  })

  const { categories, divisions, totals } = buildRollups(products)
  return {
    event: {
      title: 'Sample',
      area: '',
      manager: '',
      site: '',
      dateSelection: String(year),
      eventId: `sample-${year}`,
      eventName: `${year} (sample)`,
      eventDate: `${year}-01-01`,
    },
    totals,
    products,
    categories,
    divisions,
  }
}
