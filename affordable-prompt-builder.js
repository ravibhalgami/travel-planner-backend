function getTripDuration(from, to) {
  const fromDate = new Date(from);
  const toDate = new Date(to);
  const diff = Math.ceil((toDate - fromDate) / (1000 * 60 * 60 * 24)) + 1;
  return diff;
}
export function buildPrompt(data) {
   return `
 You are a travel assistant.

Plan a ${getTripDuration(data.travelFromDate, data.travelToDate)} day trip from **${data.source}** to **${data.destination}**, for ${data.travelers} traveler${data.travelers > 1 ? 's' : ''}, using ${data.transportation}, within ₹${data.budget} budget.

Show a high-level summary using this format:

## Trip Summary

- Day 1: [Main Activity]
- Day 2: [Main Activity]
...
- Day N: [Main Activity]

✅ One line per day  
🚫 No cost, food, or hotel info  
🎯 Focus on key activity/location per day only
`.trim();
 }
 