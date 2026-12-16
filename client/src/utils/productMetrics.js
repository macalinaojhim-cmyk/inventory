/**
 * Inventory metric calculations — frontend-derived.
 *
 * ============================================================================
 * WHY THIS FILE EXISTS
 * ----------------------------------------------------------------------------
 * The Product model exposed by the Express API contains only:
 *   productId, productName, category, annualDemand, costPerOrder,
 *   holdingCost, leadTime, currentStock
 *
 * EOQ, EOI, ROP and "days of stock remaining" are NOT part of that model, but
 * the existing UI displays them. They are therefore derived here, in one place,
 * so they can be swapped for API-provided values without touching components.
 *
 * ============================================================================
 * INPUT DEFINITIONS (units matter — please confirm with the backend owner)
 * ----------------------------------------------------------------------------
 *   annualDemand  units consumed per YEAR.          > 0 for a meaningful EOQ.
 *   costPerOrder  currency per ORDER placed.        >= 0 (0 yields EOQ 0).
 *   holdingCost   currency per UNIT per YEAR.        > 0 required to divide.
 *                 ASSUMED to be an absolute per-unit-per-year cost, which is
 *                 what the formula below requires. If it is actually a
 *                 percentage/interest rate of unit cost, this formula is wrong
 *                 and must change — see "UNRESOLVED" at the bottom.
 *   leadTime      days.
 *   currentStock  units on hand.
 *
 * All inputs are coerced with Number(); non-numeric/null/undefined becomes 0 so
 * the UI can never render NaN or Infinity.
 *
 * ============================================================================
 * FORMULAS
 * ----------------------------------------------------------------------------
 *   dailyDemand = annualDemand / 365
 *   EOQ         = round( sqrt( (2 * annualDemand * costPerOrder) / holdingCost ) )
 *   EOI (days)  = round( (EOQ / annualDemand) * 365 )
 *   ROP         = floor( dailyDemand * leadTime )
 *   daysLeft    = round( currentStock / dailyDemand ), null when dailyDemand == 0
 *
 * ============================================================================
 * COMPARISON WITH THE LEGACY PHP (server/calculations/functions.php)
 * ----------------------------------------------------------------------------
 * The legacy file IS present in this repository, so this is a code-to-code
 * comparison, not a memory of it. It is NOT verified against the Express API,
 * and that API may calculate these differently or not at all.
 *
 *   legacy calculateEOQ: annualDemand = daily_demand * 365, then
 *       round(sqrt((2 * annualDemand * ordering_cost) / holding_cost)),
 *       returning 0 when daily_demand <= 0 || ordering_cost < 0 || holding_cost <= 0.
 *     -> Equivalent here, because the new model already stores the ANNUAL
 *        demand, so the "* 365" step is simply not needed.
 *
 *   legacy calculateEOI: round((eoq / annualDemand) * 365), returning 0 when
 *       daily_demand <= 0.
 *     -> Equivalent (same extra guard for eoq <= 0).
 *
 *   legacy calculateROP: returns daily_demand * lead_time UNROUNDED (a float).
 *     -> DELIBERATE, DOCUMENTED DEVIATION: floor() is applied here so the
 *        value is displayable and stable. For integer stock levels this is
 *        equivalent to the legacy comparison: stock <= ROP iff
 *        stock <= floor(ROP) whenever stock is an integer. Status
 *        classification therefore matches the legacy behaviour exactly.
 *
 *   legacy calculateDayOfStockRemaining: round(stock / daily_demand) with NO
 *       zero guard.
 *     -> DEVIATION: returns null when dailyDemand is 0 instead of dividing by
 *        zero (which is a DivisionByZeroError in PHP 8). Callers render "—".
 *
 * ============================================================================
 * UNRESOLVED — needs backend confirmation
 * ----------------------------------------------------------------------------
 *  1. Does inventory-api already return eoq / eoi / rop / days-remaining?
 *     If yes, under what field names? These helpers should then be deleted
 *     and the API values read directly (otherwise the UI and any server-side
 *     report can disagree).
 *  2. Is holdingCost an absolute amount per unit per year (assumed), or a
 *     percentage of unit cost? The formula depends on it.
 *  3. Is annualDemand stored per year, or per some other period?
 *  4. Should ROP use a service level / safety stock (z * sigma * sqrt(LT))?
 *     The legacy code does not, and neither does this.
 * ============================================================================
 */

export const DAYS_PER_YEAR = 365;

function toNumber(value, fallback = 0) {
  const number = Number(value);

  return Number.isFinite(number) ? number : fallback;
}

/** Annual demand converted to demand per day. */
export function getDailyDemand(product) {
  return toNumber(product?.annualDemand) / DAYS_PER_YEAR;
}

/** Economic Order Quantity (units per order). Returns 0 when inputs are unusable. */
export function calculateEOQ(product) {
  const annualDemand = toNumber(product?.annualDemand);
  const costPerOrder = toNumber(product?.costPerOrder);
  const holdingCost = toNumber(product?.holdingCost);

  if (annualDemand <= 0 || costPerOrder < 0 || holdingCost <= 0) {
    return 0;
  }

  return Math.round(
    Math.sqrt((2 * annualDemand * costPerOrder) / holdingCost)
  );
}

/** Economic Order Interval (days between orders). Returns 0 when unusable. */
export function calculateEOI(product) {
  const annualDemand = toNumber(product?.annualDemand);
  const eoq = calculateEOQ(product);

  if (annualDemand <= 0 || eoq <= 0) {
    return 0;
  }

  return Math.round((eoq / annualDemand) * DAYS_PER_YEAR);
}

/**
 * Reorder Point (units).
 * floor() keeps this equivalent to the legacy unrounded comparison for
 * integer stock levels, while giving the UI a whole-number threshold.
 */
export function calculateROP(product) {
  const leadTime = toNumber(product?.leadTime);

  return Math.floor(getDailyDemand(product) * leadTime);
}

/**
 * Days the current stock will last.
 * Returns null when there is no demand to divide by, so callers can render a
 * placeholder instead of Infinity/NaN.
 */
export function calculateDaysOfStockRemaining(product) {
  const dailyDemand = getDailyDemand(product);

  if (dailyDemand <= 0) {
    return null;
  }

  return Math.round(toNumber(product?.currentStock) / dailyDemand);
}

/**
 * All derived values for a product in one call.
 * Components should prefer this over calling the individual helpers.
 */
export function getProductMetrics(product) {
  return {
    dailyDemand: getDailyDemand(product),
    eoq: calculateEOQ(product),
    eoi: calculateEOI(product),
    rop: calculateROP(product),
    daysOfStockRemaining: calculateDaysOfStockRemaining(product),
  };
}
