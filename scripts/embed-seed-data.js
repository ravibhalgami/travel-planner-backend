import fs from 'fs';
import pk from  'pg';
import { Ollama } from 'ollama';
import axios from 'axios';


const { Client } = pk;
const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

const client = new Client({
    host: 'localhost',
    user: 'growlt286',
    password: 'Ravi@1234',
    database: 'travel_planner_vector',
    port: 5432,
});

async function run() {
    try {
        await client.connect();
        const seedData = JSON.parse(fs.readFileSync('data/knowledge/seed.json', 'utf8'));
        for (const route of seedData) {
            const text = `Route from ${route.origin} to ${route.destination}. ${route.routeSummary}`;
            // const text = `${route.origin} to ${route.destination} by ${route.transport} with a budget of ${route.budget}`;
            // const res = await axios.post('http://127.0.0.1:11434/api/embeddings', {
            //     model: 'mxbai-embed-large',
            //     input: text
            // }, {
            //     headers: { 'Content-Type': 'application/json' }
            // });

            // console.log(res);
            

            //     const data = await res.json();
            //     console.log(data);

            const embRes = await ollama.embed({
                model: 'mxbai-embed-large:latest',
                input: text,
            });

            const embedding = `[${embRes.embeddings.join(', ')}]`;

            const query = `
                INSERT INTO travel_routes (origin, destination, route_summary, embedding)
                VALUES ($1, $2, $3, $4)
                ON CONFLICT (origin, destination) DO UPDATE 
                SET route_summary = EXCLUDED.route_summary, embedding = EXCLUDED.embedding;
            `;
            await client.query(query, [route.origin, route.destination, route.routeSummary, embedding]);

        }
        console.log('Seed data inserted successfully');
        await client.end();
    } catch (error) {
        console.error('Error:', error.message);
    }
}
run();
// await client.end();





