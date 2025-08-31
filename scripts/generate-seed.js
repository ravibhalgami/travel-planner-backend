import fs from 'fs';
import path from 'path';
import axios from 'axios';

// const outputFilePath = path.join(__dirname, '../data/knowledge/seed.json');
const outputFilePath = path.resolve("data/knowledge/seed.json");
const routes = [
  // Ahmedabad as origin
  { origin: "Ahmedabad", destination: "Gir National Park" },
  { origin: "Ahmedabad", destination: "Somnath" },
  { origin: "Ahmedabad", destination: "Dwarka" },
  { origin: "Ahmedabad", destination: "Bhuj" },
  { origin: "Ahmedabad", destination: "Kevadia" },
  { origin: "Ahmedabad", destination: "Champaner-Pavagadh Archaeological Park" },
  { origin: "Ahmedabad", destination: "Saputara" },
  { origin: "Ahmedabad", destination: "Modhera" },
  { origin: "Ahmedabad", destination: "Patan_(Gujarat)" },
  { origin: "Ahmedabad", destination: "Khedbrahma" },

  // Vadodara as origin
  { origin: "Vadodara", destination: "Champaner-Pavagadh Archaeological Park" },
  { origin: "Vadodara", destination: "Kevadia" },
  { origin: "Vadodara", destination: "Ahmedabad" },
  { origin: "Vadodara", destination: "Saputara" },
  { origin: "Vadodara", destination: "Patan_(Gujarat)" },

  // Rajkot as origin
  { origin: "Rajkot", destination: "Junagadh" },
  { origin: "Rajkot", destination: "Gir National Park" },
  { origin: "Rajkot", destination: "Somnath" },
  { origin: "Rajkot", destination: "Dwarka" },
  { origin: "Rajkot", destination: "Porbandar" },

  // Surat as origin
  { origin: "Surat", destination: "Saputara" },
  { origin: "Surat", destination: "Ahmedabad" },
  { origin: "Surat", destination: "Kevadia" },

  // Bhuj as origin
  { origin: "Bhuj", destination: "Mandvi" },
  { origin: "Bhuj", destination: "Kutch" },
  { origin: "Bhuj", destination: "Ahmedabad" },

  // Jamnagar as origin
  { origin: "Jamnagar", destination: "Marine National Park" },
  { origin: "Jamnagar", destination: "Dwarka" },
  { origin: "Jamnagar", destination: "Birdwatching" },

  // Porbandar as origin
  { origin: "Porbandar", destination: "Dwarka" },
  { origin: "Porbandar", destination: "Somnath" },
  { origin: "Porbandar", destination: "Gir National Park" },

  // Somnath as origin
  { origin: "Somnath", destination: "Diu" },
  { origin: "Somnath", destination: "Gir National Park" },
  { origin: "Somnath", destination: "Junagadh" },
  { origin: "Somnath", destination: "Dwarka" },

  // Dwarka as origin
  { origin: "Dwarka", destination: "Somnath" },
  { origin: "Dwarka", destination: "Porbandar" }
];


async function getSummary(place) {
    const apiUrl = `https://en.wikivoyage.org/api/rest_v1/page/summary/${encodeURIComponent(place)}`;
    try {
        const response = await axios.get(apiUrl, {timeout: 8000});
        return response.data.extract || null;
    } catch (error) {
        console.error(`Error fetching summary for ${place}:`, error.message);
        return null;
    }
}

async function main() {
    const seedData = [];
    for (const route of routes) {
        const { origin, destination, budget, transport } = route;
        const originSummary = await getSummary(origin);
        const destinationSummary = await getSummary(destination);

        if (!destinationSummary) {
            console.warn(`No summary found for destination: ${destination}`);
            continue;
        }

        if (originSummary && destinationSummary) {
            // budgets.forEach(budget => {
                // transports.forEach(transport => {
                    seedData.push({
                        origin,
                        destination,
                        budget,
                        transport,
                        originSummary,
                        destinationSummary
                    }); 
                // });
            // });
        } else {
            console.warn(`Skipping route from ${origin} to ${destination} due to missing summaries.`);
        }
    }
    fs.mkdirSync(path.dirname(outputFilePath), { recursive: true });
    fs.writeFileSync(outputFilePath, JSON.stringify(seedData, null, 2));
    console.log(`Seed data generated and saved to ${outputFilePath}`);
}

main().catch(err => {
    console.error('Error generating seed data:', err);
});