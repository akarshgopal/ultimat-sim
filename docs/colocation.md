# Co-location: what one site can share

Every number here comes from `node scripts/colocation.cjs`, run at the frontier (every design lean, costs at 1.5× raw materials).

## What the simulator already shares

A plant that needs hydrogen, ammonia, methanol, CO₂, float glass or caustic builds the unit that makes it on the same site, on the same array, whenever that is cheaper than buying. The intermediate never meets a market, a margin or a truck. That is why diesel at the frontier is $0.20/kg with $0.26 of on-site hydrogen in it, not hydrogen bought at $2.00.

New in this pass: aluminium's Bayer caustic now comes from a chlor-alkali cell room on the same site, whose chlorine and hydrogen are sold. Aluminium falls from $0.993 to $0.892/kg (−10%) and PV modules from $0.842 to $0.829.

## Where byproducts run out of buyers

Building every frontier product to world demand makes far more of some byproducts than the world buys:

| Byproduct | Made | World market | Ratio |
|---|---|---|---|
| Oxygen | 1,982 Mt/yr | 300 Mt | 6.6× |
| Magnesium (from sea salts) | 1,673 Mt/yr | 21 Mt | 80× |
| Salt | 1,036 Mt/yr | 270 Mt | 3.8× |
| Potash | 201 Mt/yr | 82 Mt | 2.5× |
| Chlorine | 76 Mt/yr | 77 Mt | 1.0× |

The scoreboard already docks revenue that has no buyer: $0.24/kg of hydrogen's oxygen credit and $0.07/kg of ethylene's. Selling byproducts pays for the first plants and then stops. Past that point a byproduct is only worth something as the feed of a neighbour.

## Neighbours worth adding

None of these is in the catalogue yet. Each turns a stranded stream or a bought feed into an on-site one.

| Neighbour | Takes | Replaces | Size of the prize |
|---|---|---|---|
| Soda ash from caustic and captured CO₂ | caustic, CO₂ (both made on site) | bought soda ash | 29% of float glass cost |
| Carbon from methane pyrolysis | Sabatier methane; returns its hydrogen | bought carbon anodes and reductant | 19% of aluminium, 32% of silicon |
| Magnesium metal and titanium tetrachloride | sea magnesium salts, chlorine | bought Mg and TiCl₄ | all but 3% of titanium's cost |
| Nitric acid and ammonium nitrate burning pure oxygen | ammonia, oxygen | air compressor, tail-gas train | 1 kg O₂ per kg acid: a small oxygen sink |
| Magnesium oxide cements, or carbonate as a CO₂ sink | sea magnesium | cement, or nothing | the only sink at magnesium's scale |
| EVA from ethylene, methanol and oxygen | ethylene, methanol, oxygen | bought encapsulant | 17% of PV module cost |

Oxygen has no neighbour at its own scale. Steel, nitric acid, smelting and water treatment together are already inside the 300 Mt market. Most of the oxygen is vented, and the plan should price it that way.

## Overhead: the stack nobody has engineered

At the frontier the largest remaining cost of several products is a flat screening constant per kg ("other O&M": labour, maintenance, catalysts, site services), not energy or equipment:

| Product | Flat upkeep | Share of cost |
|---|---|---|
| Ammonia | $0.072/kg | 50% |
| Urea | $0.041/kg | 38% |
| Methanol | $0.053/kg | 31% |
| Cement | $0.005/kg | 29% |
| Caustic | $0.050/kg | 26% |
| Ethylene | $0.075/kg | 22% |
| Float glass | $0.030/kg | 19% |

These constants do not shrink with plant size, with lean designs or with neighbours, and each captive unit brings its own. This is where co-location should pay most: one control room, one maintenance crew, one water plant, one substation-free DC bus and one fence for a dozen units. The simulator cannot show it yet because upkeep is a constant per recipe.

## Heat

The designs already reuse heat inside a unit (synthesis reactors feed their reboilers, the Haber loop regenerates its sorbent, the pellet plant dries on the shaft's off-gas). Passing heat between units is worth little at the frontier: with energy under a cent per kWh, the whole Sabatier exotherm is about two cents per kg of methane.

## Next steps, in order of value

1. Replace the flat upkeep constants with a staffed, shared-site model (people, spares, catalysts, services per site and per unit).
2. Add the soda-ash and methane-pyrolysis carbon recipes; both use only streams the site already makes.
3. Add magnesium metal and titanium tetrachloride to close the Kroll loop on sea salts and chlorine.
4. Let a plant use a neighbour's byproduct as a feed directly, so stranded streams are priced at their value on site, not at a market they cannot reach.
