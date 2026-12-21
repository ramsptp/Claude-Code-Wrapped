/**
 * A rough water and carbon estimate, shown as a range.
 *
 * There is no official per-reply figure for Claude, and published figures for
 * other AI models differ a lot. So each Claude reply is counted as one AI
 * response, priced at the lowest and the highest published per-response
 * figures we found. The page says it is an estimate and links these sources.
 */
export const FOOTPRINT_SOURCES = {
  low: {
    label: "Google's measurement of a median Gemini text prompt (2025)",
    url: 'https://cloud.google.com/blog/products/infrastructure/measuring-the-environmental-impact-of-ai-inference',
    waterMl: 0.26,
    co2g: 0.03,
  },
  high: {
    label: "Mistral's life-cycle analysis of a 400-token Le Chat reply (2025)",
    url: 'https://mistral.ai/news/our-contribution-to-a-global-environmental-standard-for-ai',
    waterMl: 45,
    co2g: 1.14,
  },
  car: {
    label: 'UK government conversion factors, average petrol car (about 170 g CO₂e per km)',
    url: 'https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting',
    co2gPerKm: 170,
  },
};

export const CUP_ML = 250; // a cup of tea

/** @param {number} replies @returns {{ water: [number, number], co2: [number, number] } | null} litres and kg */
export function estimateFootprint(replies) {
  if (!replies) return null;
  const { low, high } = FOOTPRINT_SOURCES;
  return {
    water: [(replies * low.waterMl) / 1000, (replies * high.waterMl) / 1000],
    co2: [(replies * low.co2g) / 1000, (replies * high.co2g) / 1000],
  };
}
