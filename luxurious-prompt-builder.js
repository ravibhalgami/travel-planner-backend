export function buildPrompt(data) {
  return `
You are a premium travel concierge assistant.

Create a **luxurious and experience-rich** travel itinerary that fits **within a total budget of ₹${data.budget}** for the trip.

- **Source Location**: ${data.source}
- **Destination**: ${data.destination}
- **Travel Dates**: From ${data.travelFromDate} to ${data.travelToDate}
- **Number of Travelers**: ${data.travelers}
- **Preferred Transportation**: ${data.transportation}

### Your task:

1. 🗓️ Design a **day-wise itinerary** with must-see landmarks, high-end local experiences, and cultural highlights.
2. ✈️ Recommend **premium transport options** (e.g., ${data.transportation}) — only if they fit within the budget.
3. 🏨 Suggest **high-quality accommodations** like boutique hotels or 4-star stays — but keep costs in check.
4. 🍽️ Recommend **refined yet budget-aligned dining** options — focus on one premium meal per day, balance others.
5. 💰 Provide a **cost breakdown per day** (transport, stay, food, entry fees, etc.).
6. 🧾 Sum the total estimated cost and make sure it stays **within ₹${data.budget}**.
7. ✍️ Format output in **Markdown** with clear headings, cost tables, and bullet points.
8. 💼 Maintain a **classy but realistic** tone, suitable for an upscale yet budget-aware travel app.

### Constraints:

- **DO NOT** exceed the total budget of ₹${data.budget}.
- Prioritize **quality over quantity** while maintaining affordability.
- Replace expensive options with classy alternatives if needed to stay on budget.
`.trim();
}