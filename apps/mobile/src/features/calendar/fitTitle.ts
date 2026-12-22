/** Rough width of a semibold word, as a multiple of its font size (rounded up). */
function wordWidth(word: string) {
  let total = 0;
  for (const c of word) total += /[mwMW]/.test(c) ? 0.92 : /[iljtfrI.,'!:]/.test(c) ? 0.38 : /[A-Z]/.test(c) ? 0.72 : 0.58;
  return total;
}

/** Shrinks a day's title size until its longest word fits the card, so words don't split. */
export function fitTitle(size: number, titles: string[], cardWidth: number, minSize = 12) {
  if (cardWidth <= 0) return size;
  const widest = Math.max(1, ...titles.flatMap((t) => t.split(/\s+/)).map(wordWidth));
  return Math.max(minSize, Math.min(size, Math.floor(cardWidth / widest)));
}
