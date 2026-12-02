// Independent of the legacy setup priority. Compare each historical close
// with the averages that were known at that close.
function reversalSignal(closes, ema, sma, factors) {
  const last = closes.length - 1;
  let origin = last - 1;
  for (; origin >= Math.max(0, last - 5); origin--) {
    if (ema[origin] > 0 && sma[origin] > 0 && closes[origin] <= ema[origin] &&
        closes[origin] < sma[origin] && ema[origin] < sma[origin]) break;
  }
  if (origin < Math.max(0, last - 5) || !factors.priceAboveEma21) return null;
  const rising = factors.ema21.slope5Dir === 'UP';
  const { hist, prevHist } = factors.macd;
  const momentum = Number.isFinite(hist) && Number.isFinite(prevHist) && hist > prevHist;
  const confirmed = factors.priceAboveSma30 && rising && momentum && factors.rsiDaily > 50;
  if (!confirmed && Number(rising) + Number(momentum) + Number(factors.rsiDaily > 45) < 2) return null;
  return confirmed ? 'confirmed' : 'early';
}

module.exports = { reversalSignal };
