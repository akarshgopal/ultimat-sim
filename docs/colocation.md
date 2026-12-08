# Co-location: what one site can share

Every number here comes from `node scripts/colocation.cjs`, run at the frontier (every design lean, costs at 1.5× raw materials).

## What one site shares

**Intermediates.** A plant that needs hydrogen, ammonia, methanol, CO₂, float glass, caustic, soda ash, carbon, magnesium metal or titanium tetrachloride builds the unit that makes it on the same site, on the same array, whenever that is cheaper than buying. A supplier can have its own supplier, three levels deep (`integration.maxDepth`). The intermediate never meets a market, a margin or a truck. That is why diesel at the frontier is $0.20/kg with $0.26 of on-site hydrogen in it, not hydrogen bought at $2.00.

**Byproducts.** A byproduct made anywhere on the site feeds a neighbour that would otherwise buy that product. The purchase and the sale both disappear, along with the haul to port, and neither depends on a market having room. If the market pays more for the byproduct than the feed costs delivered, it is sold instead.

**People.** Upkeep is no longer a flat constant per kg. 30% of each recipe's constant is kept as consumables per kg. The rest is an allowance for people, and the site pays the lesser of that allowance and one crew counted over every unit on the site (see "Overhead" below).

## Polymers

Twelve recipes take the site's ethylene and methanol on to the plastics: polyethylene, propylene and polypropylene, PVC, ethanol, ethylene glycol, paraxylene, terephthalic acid and PET, and the PV module's encapsulant by way of acetic acid and vinyl acetate. Each is one unit that buys its feeds, and the company makes a feed on site when that is cheaper.

| Product | Price | Today | Frontier | Frontier, oxygen unsold | Largest frontier cost |
|---|---|---|---|---|---|
| Polyethylene | $0.85/kg | $1.02 | $0.27 | $0.40 | ethylene |
| Propylene | $0.755 | $1.39 | $0.47 | $0.47 | methanol |
| Polypropylene | $0.83 | $1.01 | $0.45 | $0.45 | propylene |
| PVC | $0.72 | $0.91 | −$0.13 | −$0.02 | ethylene |
| Ethanol | $0.55 | $0.67 | $0.17 | $0.31 | ethylene |
| Ethylene glycol | $0.45 | $0.90 | $0.14 | $0.27 | ethylene |
| Paraxylene | $0.86 | $1.95 | $0.68 | $0.68 | methanol |
| Terephthalic acid | $0.625 | $0.69 | $0.42 | $0.42 | paraxylene |
| PET | $0.78 | $0.88 | $0.47 | $0.51 | terephthalic acid |
| Acetic acid | $0.45 | $0.54 | $0.12 | $0.13 | methanol |
| Vinyl acetate | $0.84 | $0.86 | $0.19 | $0.28 | ethylene, acetic acid |
| EVA encapsulant film | $1.50 | $1.39 | $0.23 | $0.43 | ethylene |

Each plant is priced at the size its cost was published for where that is larger than 100 t/day (polyethylene 712 t/day, PVC 2,330, glycol 2,050, terephthalic acid 5,000). The oxygen-unsold column was not rerun at those sizes: it is the frontier column plus the oxygen credit measured at 100 t/day, which is a credit per kg and does not depend on plant size.

One of the twelve pays today, barely: the encapsulant film (0.98× its price), on bought ethylene and vinyl acetate: film sells at $1.50/kg against about $0.83 of monomer, a margin that moves with the resin price, which ran from 8,700 to 13,050 CNY/t in the first half of 2026 (SMM). Vinyl acetate is 4% above price on bought feed; terephthalic acid and PET 12–13%; polyethylene, acetic acid, ethanol and polypropylene 20–22%; PVC 27%. Glycol costs 2.0× its price: at China's top-grade ethylene use, the 0.60 kg of ethylene alone costs more than the $0.45 the glycol sells for. Propylene and paraxylene, made from bought methanol, cost 1.8–2.3×. At the frontier all twelve are below price.

**PVC and the cell room.** PVC is 57% chlorine. A plant may now take a feed from the coproduct of a unit it builds to sell something else: the PVC plant builds a chlor-alkali cell room sized so its chlorine covers the plant (0.65 kg of caustic soda per kg of PVC), uses the chlorine and sells the caustic and hydrogen. PVC costs $0.44/kg before those sales. At today's caustic and hydrogen prices the sales pay for all of it, which is the same credit the caustic row takes for its chlorine; both cannot be true at world scale. Read PVC as $0.44/kg, 0.61× its price. Today the cell room does not pay and PVC buys its chlorine.

**The module's encapsulant.** The PV module buys 0.067 kg of EVA film per kg. Made on site it took the module from $0.773 to $0.698/kg at the frontier when both were priced at 100 t/day; at the plants' published sizes the module is $0.677/kg.

**Limits.**

- The ethylene-based rows lean on ethylene's oxygen credit, about $0.11/kg of ethylene. The third column prices oxygen at nothing and is the safer reading.
- The olefin recipes take 2.96 kg of methanol per kg of olefin, measured on a commercial DMTO unit (Tian et al. 2015); the 0.30 kg of butenes, heavier olefins, fuel gas and coke made beside it are burned for no credit. The plant costs the IEA's $1,000 per annual tonne of olefin.
- Propylene takes the methanol-to-olefins design, as one light-olefins plant with a different catalyst and recycle. It still costs more than ethylene before credits ($0.47 against $0.42) because its methanol comes from the stand-alone methanol recipe.
- The electric dichloroethane cracker in the PVC plant is unproven. The cell room and the PVC plant are firmed separately, so the cell room runs a few percent more hours and sells its spare chlorine.
- Acetic acid makes its CO from CO₂ and hydrogen by reverse water-gas shift. The shift reactor's cost (a third on top of a carbonylation plant) is an estimate: no installed cost for one was found. Acetic acid and vinyl acetate take the IEA's 2009 best-practice energy (1.28 and 1.6 kWh/kg, plus 0.2 for the shift's heat). Vinyl acetate's feed ratios come from a market report; no licensor figures were found.
- The film line's energy (0.45 kWh/kg) and additives (1.17 wt%) come from a film maker's audited filings and a permitted formulation; the resin's energy from the Versalis licence. The film's price is First Applied's 2025 average, which blends EVA with dearer POE film.
- The acetic acid plant sits four levels below the module, one more than a site integrates, so it buys its methanol when the module is the plant being built.
- Paraxylene's yield (57% of methanol carbon) is an estimate; no public mass balance was found. Its light paraffins (0.83 kg per kg) are burned on site for no credit.
- Plant costs come from announced projects and company filings (the packs in `data/tea-screening.js` list them). The ethanol and aromatics plants have none and are estimates. Where the source names its plant (150 kt to 2.5 Mt a year), the cost is anchored at that size and the scoreboard prices the plant at that size (up to 5,000 t/day), so it pays the quoted cost per unit of capacity. The olefin plants are designs (`engine/designs/synthesis.js`) and are not anchored ([assumptions](assumptions.md#plant-size)).
- The markets overlap: polyethylene is counted beside the ethylene it is made from, and so are polypropylene and propylene, and PET and its three intermediates. The scoreboard's world tonnage counts each row.

## What the new neighbours do

Scoreboard cost at the frontier, with the new units on site against buying their products, as measured with every plant at 100 t/day (at the plants' published sizes float glass is $0.101/kg and the PV module $0.677/kg made on site; the bought-feed column was not rerun):

| Product | Buying the feed | Made on site | Units added |
|---|---|---|---|
| Titanium | $8.45/kg | $2.93/kg | TiCl₄ chlorinator, magnesium cells, CO₂ electrolysis cell for carbon |
| Float glass | $0.164/kg | $0.107/kg | soda ash from caustic and captured CO₂ |
| Silicon metal | $0.732/kg | $0.550/kg | CO₂ electrolysis cell for carbon |
| PV module | $0.741/kg | $0.698/kg | glass, silicon and EVA film upstream |
| Polysilicon | $2.537/kg | $2.360/kg | carbon |

Aluminium's Bayer caustic comes from a chlor-alkali cell room on the same site: $0.919 → $0.830/kg.

**The titanium loop closes.** The Kroll reactor turns TiCl₄ and magnesium into titanium and magnesium chloride. On one site the magnesium chloride (3.98 kg per kg of titanium) goes back to the magnesium cells, and the cells' chlorine (2.96 kg) goes back to the chlorinator. The chlorinator's CO₂ (0.92 kg) goes back to the carbon cell, which returns it as the carbon the chlorinator burns. Magnesium, chlorine and carbon all circulate. The site buys rutile (1.67 kg per kg of titanium) and sells titanium and 0.67 kg of oxygen. At 10 t/d at Mejillones that is $3.00/kg against $8.47 when TiCl₄ and magnesium are bought.

**Limits of the new recipes.** All four are screening recipes. The soda-ash and TiCl₄ capex figures are order-of-magnitude with no plant quote behind them. Carbon comes from a molten-carbonate cell that splits CO₂ into carbon and oxygen, with no hydrogen or methane step ([design](designs/carbon.md)); no such plant exists, and the frontier cell assumes a resistance and a melt loss that have not been measured. Stand-alone it costs $0.20/kg before any oxygen credit. It is credited as reductant and chlorinator carbon but not as baked aluminium anodes, which need a paste and baking plant that is not modelled. Aluminium still buys its anodes (20% of its cost).

## Where byproducts run out of buyers

Building every frontier product to world demand makes far more of some byproducts than the world buys:

| Byproduct | Made | World market | Ratio |
|---|---|---|---|
| Oxygen | 2,069 Mt/yr | 300 Mt | 6.9× |
| Magnesium (from sea salts) | 1,673 Mt/yr | 21 Mt | 80× |
| Salt | 1,036 Mt/yr | 270 Mt | 3.8× |
| Potash | 201 Mt/yr | 82 Mt | 2.5× |
| Bromine | 92 Mt/yr | 0.4 Mt | 213× |
| Chlorine | 80 Mt/yr | 77 Mt | 1.0× |

The scoreboard already docks revenue that has no buyer: $0.24/kg of hydrogen's oxygen credit and $0.12/kg of ethylene's. Selling byproducts pays for the first plants and then stops. Past that point a byproduct is only worth something as the feed of a neighbour.

## Neighbours still worth adding

| Neighbour | Takes | Replaces | Size of the prize |
|---|---|---|---|
| Anode paste and baking for carbon from CO₂ | site carbon | bought carbon anodes | 20% of aluminium |
| Nitric acid and ammonium nitrate burning pure oxygen | ammonia, oxygen | air compressor, tail-gas train | 1 kg O₂ per kg acid: a small oxygen sink |
| Magnesium oxide cements, or carbonate as a CO₂ sink | sea magnesium | cement, or nothing | the only sink at magnesium's scale |

Oxygen has no neighbour at its own scale. Steel, nitric acid, smelting and water treatment together are already inside the 300 Mt market. Most of the oxygen is vented, and the plan should price it that way.

## Overhead: people

At the frontier the largest remaining cost of several products was a flat constant per kg ("other O&M"): 50% of ammonia, 38% of urea, 31% of methanol, 26% of caustic. A constant cannot shrink with size or with neighbours, so the people are now counted.

One crew runs the whole site. Operators per shift are √(6.29 + 31.7 × solids steps² + 0.23 × steps) (Turton's correlation). Steps are the site's process units; units of a recipe fed from rock or brine count as solids steps. A plant shipping more than 100 t/d counts each step as √(size ÷ 100 t/d) steps and each solids step as the fourth root, so staff grow with about the quarter power of capacity. Each shift position takes 4.5 people at $60,000 a year, times 2.73 for supervision, laboratory and overhead. The smallest crew is 11.5 operators and $1.9M a year.

30% of each recipe constant stays as consumables per kg. The rest is the allowance for people, and the site pays the lesser of the allowance and the crew.

"Other O&M" per kg at Mejillones, flat constant → staffed (operators in brackets):

| Plant | 100 t/d | 1,000 t/d | 10,000 t/d |
|---|---|---|---|
| Ammonia | $0.072 → $0.072 (13) | $0.072 → $0.028 (15) | $0.072 → $0.022 (21) |
| Urea | $0.046 → $0.046 (13) | $0.046 → $0.022 (16) | $0.046 → $0.015 (23) |
| Methanol | $0.053 → $0.053 (13) | $0.053 → $0.023 (15) | $0.053 → $0.017 (22) |
| Caustic | $0.050 → $0.050 (32) | $0.050 → $0.039 (54) | $0.050 → $0.019 (95) |
| Float glass | $0.040 → $0.040 (52) | $0.040 → $0.040 (79) | $0.040 → $0.019 (140) |
| Aluminium | $0.114 → $0.114 (77) | $0.114 → $0.094 (124) | $0.114 → $0.045 (220) |

Ammonia at 1,000 t/d falls from $0.068 to $0.025/kg.

Three things follow:

- **At 100 t/d a single plant hardly changes.** A minimum crew costs about what the recipe constants allowed. The scoreboard ranks plants at 100× their reference size (100 t/d for most, 1,000 t/d for aluminium and silicon metal), or at the size of the plant their cost was published for where that is larger. The rows that move are the chains, where one crew runs every unit on the site: ethylene $0.327 → $0.314, propylene $0.541 → $0.472, polyethylene $0.364 → $0.330, PET $0.618 → $0.524, paraxylene $0.793 → $0.676, EVA film $0.355 → $0.305, and aluminium $0.851 → $0.830. The overhead stack comes down with plant size and with the number of units a crew shares.
- **Below about 100 t/d the allowance is smaller than a crew.** The model charges the allowance, which means small plants are assumed to run unattended on a remote-operations budget. That is a design requirement for the $10k to $1M rungs, not a result.
- **The crew counts are lean and coarse.** 15 operators for a 1,000 t/d ammonia plant with its electrolyzers is below current practice, and the correlation is fed one step per recipe unit where it was fitted on equipment counts. The 70% people share is one setting for every recipe; a reagent-heavy recipe is protected only by its solids crew being large. The wage, the 4.5 and the 2.73 are settings (`upkeep` in the engine defaults); `upkeep.model: 'flat'` restores the constants.

## Heat

The designs already reuse heat inside a unit (synthesis reactors feed their reboilers, the Haber loop regenerates its sorbent, the pellet plant dries on the shaft's off-gas). Passing heat between units is worth little at the frontier: with energy under a cent per kWh, the whole Sabatier exotherm is about two cents per kg of methane.

## What is still missing

1. Make-or-buy is decided on the supplier's stand-alone cost, before byproduct reuse. In the default mode this can leave a loop open that would pay if judged as a whole.
2. Only a product's own recipe can supply it. Chlorine and magnesium salts are byproducts, so a plant that needs chlorine cannot yet call up a chlor-alkali unit for it.
3. Spares, catalysts and site services are still inside the per-kg consumables share.
4. Anode baking, nitric acid and a magnesium sink (table above).
5. No buffer tank is costed for a byproduct passed between a sun-following unit and a steady one.
6. Magnesium chloride is priced at $0.08/kg, a brine-compound price applied to the anhydrous salt. Inside the titanium loop it circulates and the price does not matter; stand-alone magnesium metal from bought chloride is too cheap by roughly $0.35/kg.
