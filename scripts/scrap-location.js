import axios from "axios";
import { Ollama } from "ollama";
import { Client } from "pg";

const client = new Client({
    host: 'localhost',
    user: 'growlt286',
    password: 'Ravi@1234',
    database: 'travel_planner_vector',
    port: 5432,
});


const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

async function scrapLocationData(location) {
    try {
        const url = `https://en.wikivoyage.org/w/api.php?action=query&prop=extracts&titles=${encodeURIComponent(location)}&explaintext=1&format=json`
        const response = await axios.get(url, {timeout: 10000});
        const page = Object.values(response.data.query.pages)[0];
        return page.extract || "";
    } catch (error) {
        console.error(`Error fetching data for ${location}:`, error.message);
        return null;
    }
}

async function getEmbedding(text) {
    try {
        const embRes = await ollama.embed({
            model: 'mxbai-embed-large:latest',
            input: text,
        });

        return `[${embRes.embeddings.join(', ')}]`;
    } catch (error) {
        console.error(`Error getting embedding for text: ${text}`, error.message);
        return null;
    }
}

async function main() {
    try {
        await client.connect();
        const locations = ['Ahmedabad', 'Dwarka', 'Kutch', 'Bhuj', 'Gir Forest National Park', 'Veraval', 'Junagadh', 'Saputara', 'Vadodara', 'Rajkot', 'Surat', 'Patan (Gujarat)', 'Kevadia', 'Champaner-Pavagadh Archaeological Park', 'Mandvi', 'Birdwatching'];
        for (const location of locations) {
            const locationData = await scrapLocationData(location);
            if (!locationData) {
                console.warn(`No data found for ${location}`);
                continue;
            }
            const embedding = await getEmbedding(locationData);
            const query = `
            INSERT INTO locations (name, content, embedding)
            VALUES ($1, $2, $3)
            ON CONFLICT (name) DO UPDATE SET content = EXCLUDED.content, embedding = EXCLUDED.embedding
            RETURNING *;
            `;
            await client.query(query, [location.trim().toLowerCase(), locationData, embedding]);
            console.log(`Inserted/Updated location: ${location}`);
        }
    } catch (error) {
        console.error('Error in main function:', error.message);
    }
    
}
main()