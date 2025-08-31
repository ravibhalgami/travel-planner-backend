import express from "express";
import cors from "cors";
import { Ollama } from "ollama";
import { buildPrompt } from "./affordable-prompt-builder.js";
import dotenv from "dotenv";

import mongoose, { mongo } from "mongoose";
import Tourist from "./models/Tourist.js";
import bcrypt from "bcrypt";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Client } from "pg";
import axios from "axios";
import { Pool } from "pg";
import fs from "fs";

dotenv.config();

const ollama = new Ollama({ host: "http://127.0.0.1:11434" });

const app = express();
const PORT = 3000;

app.use(cors({ origin: "*" }));
app.use(express.json());

mongoose
	.connect(process.env.MONGO_URI)
	.then(() => {
		console.log("✅ Connected to MongoDB");
	})
	.catch((err) => {
		console.error("❌ MongoDB connection error:", err.message);
	});

function normalizePlace(name) {
	return name.trim().toLowerCase();
}

function getTripDuration(from, to) {
	const fromDate = new Date(from);
	const toDate = new Date(to);
	const diff = Math.ceil((toDate - fromDate) / (1000 * 60 * 60 * 24)) + 1;
	return diff;
}

const pool = new Pool({
	host: "localhost",
	user: "growlt286",
	password: "Ravi@1234",
	database: "travel_planner_vector",
	port: 5432,
});

function findPlaceNameFromStream(stream) {
	const match = stream.match(
		/visit\s+(?:the\s+)?(?:famous\s+)?(.+?)(?:,|$)/i
	);
	if (match) {
		return match[1].trim();
	}
	return null;
}

async function getImageForPlace(place) {
	// const res = await fetch(
	//   `https://api.unsplash.com/search/photos?query=${encodeURIComponent(
	//     place
	//   )}&client_id=${process.env.UNSPLASH_KEY}`
	// );
	// const data = await res.json();
	// return data.results[0]?.urls?.small;

	return `https://source.unsplash.com/featured/?${encodeURIComponent(place)}`;
}

app.get("/api/trip-stream", async (req, res) => {
	try {
		res.setHeader("Content-Type", "text/event-stream");
		res.setHeader("Cache-Control", "no-cache");
		res.setHeader("Connection", "keep-alive");
		const data = req.query;
		const days = getTripDuration(data.travelFromDate, data.travelToDate);
		const travelerLabel = data.travelers > 1 ? "travelers" : "traveler";
		const prompt = `Create a detailed ${days}-day travel itinerary from ${data.source} to ${data.destination} for ${data.travelers} ${travelerLabel}, traveling by ${data.transportation}, with a ${data.budget} budget.`;
		const detectedLocations = new Set();

		// const preloadImage = async (url) => {
		//   try {
		//     await axios.head(url);
		//     return true;
		//   } catch {
		//     return false;
		//   }
		// };

		const queryEmb = await ollama.embed({
			model: "mxbai-embed-large:latest",
			input: prompt,
		});
		const embedding = `[${queryEmb.embeddings.join(",")}]`;
		const result = await pool.query(
			`
      SELECT *, embedding <=> $3::vector AS distance
      FROM travel_routes
      WHERE lower(origin) = $1 AND lower(destination) = $2 AND budget = $4
      ORDER BY distance ASC
      LIMIT 5`,
			[
				normalizePlace(data.source),
				normalizePlace(data.destination),
				embedding,
				data.budget,
			]
		);

		console.log(
			`Found ${result.rows} relevant routes for query: ${prompt}`
		);

		const context = result.rows
			.map(
				(r) =>
					`${r.origin} → ${r.destination} | ${r.description} | Budget: ${r.budget} | Transport: ${r.transport}`
			)
			.join("\n");

		const response = await ollama.chat({
			model: "llama3:latest",
			stream: true,
			messages: [
				{
					role: "system",
					content:
						"You are a travel planner AI. Answer only from the provided routes.",
				},
				{
					role: "user",
					content: `Query: ${prompt}\n\nRelevant routes:\n${context}`,
				},
			],
		});
		for await (const part of response) {
			const planDetails = part.message.content;
			res.write(
				`event: travel\ndata: ${JSON.stringify({ planDetails })}\n\n`
			);

			const matches = [
				...planDetails.matchAll(
					/visit\s+(?:the\s+)?(?:famous\s+)?(.+?)(?:,|$)/gi
				),
			];
			// console.log("matches",matches)
			for (const match of matches) {
				const placeName = match[1].trim();
				if (!detectedLocations.has(placeName)) {
					detectedLocations.add(placeName);
					console.log(`Detected place: ${placeName}`);
					const imageURL = await getImageForPlace(placeName);
					console.log(imageURL);
					if (imageURL) {
						res.write(
							`event: image\ndata: ${JSON.stringify({
								place,
								url: imageURL,
							})}\n\n`
						);
					}
				}
			}
		}
		// const buffer1 = await fs.readFileSync('test.txt', 'utf8');

		// console.log('Response from Ollama:', buffer);
		res.end();
	} catch (error) {
		console.error("❌ Ollama SDK error:", error.message);
		res.status(500).json({ error: "Failed to get response from Ollama" });
	}
});

app.post("/api/generate-trip", async (req, res) => {
	try {
		res.setHeader("Content-Type", "text/html");
		res.setHeader("Cache-Control", "no-cache");
		res.setHeader("Connection", "keep-alive");
		const data = req.body;
		const days = getTripDuration(data.travelFromDate, data.travelToDate);
		const travelerLabel = data.travelers > 1 ? "travelers" : "traveler";
		const prompt = `Create a detailed ${days}-day travel itinerary from ${data.source} to ${data.destination} for ${data.travelers} ${travelerLabel}, traveling by ${data.transportation}, with a ₹${data.budget} budget.`;

		let buffer = "";

		const queryEmb = await ollama.embed({
			model: "mxbai-embed-large:latest",
			input: prompt,
		});
		const embedding = `[${queryEmb.embeddings.join(",")}]`;
		const result = await pool.query(
			`
      SELECT *, embedding <=> $3::vector AS distance
      FROM travel_routes
      WHERE lower(origin) = $1 AND lower(destination) = $2
      ORDER BY distance ASC
      LIMIT 5`,
			[
				normalizePlace(data.source),
				normalizePlace(data.destination),
				embedding,
			]
		);

		console.log(
			`Found ${result.rows} relevant routes for query: ${prompt}`
		);

		const context = result.rows
			.map(
				(r) =>
					`${r.origin} → ${r.destination} | ${r.description} | Budget: ${r.budget} | Transport: ${r.transport}`
			)
			.join("\n");

		const response = await ollama.chat({
			model: "llama3:latest",
			stream: true,
			messages: [
				{
					role: "system",
					content:
						"You are a travel planner AI. Answer only from the provided routes.",
				},
				{
					role: "user",
					content: `Query: ${prompt}\n\nRelevant routes:\n${context}`,
				},
			],
		});
		for await (const part of response) {
			// buffer += part.message.content;
			res.write(part.message.content);
		}
		console.log("Response from Ollama:", buffer);
		res.end();
	} catch (error) {
		console.error("❌ Ollama SDK error:", error.message);
		res.status(500).json({ error: "Failed to get response from Ollama" });
	}
});

app.post("/api/v2/generate-trip", async (req, res) => {
	try {
		res.setHeader("Content-Type", "text/html");
		res.setHeader("Cache-Control", "no-cache");
		res.setHeader("Connection", "keep-alive");
		const data = req.body;
		const days = getTripDuration(data.travelFromDate, data.travelToDate);
		const travelerLabel = data.travelers > 1 ? "travelers" : "traveler";
		// const prompt = `Create a detailed ${days}-day travel itinerary from ${data.source} to ${data.destination} for ${data.travelers} ${travelerLabel}, traveling by ${data.transportation}, with a ${data.budget} budget.`;
		const searchPrompt = `${data.source} to ${data.destination}`;
		const prompt = buildPrompt(data);

		let buffer = "";

		const queryEmb = await ollama.embed({
			model: "mxbai-embed-large:latest",
			input: searchPrompt,
		});
		const embedding = `[${queryEmb.embeddings[0].join(",")}]`;
		// const embedding = queryEmb.embeddings[0];
		console.log("Embedding:", data.source, data.destination);
		const result = await pool.query(
			`
      SELECT id, origin, destination, route_summary, embedding <=> $1::vector AS distance
FROM travel_routes
WHERE lower(origin) = $2 AND lower(destination) = $3
ORDER BY embedding <=> $1::vector
LIMIT 3;`,
			[
				embedding,
				normalizePlace(data.source),
				normalizePlace(data.destination),
			]
		);

		console.log(
			`Found ${result.rows} relevant routes for query: ${prompt}`
		);
		// return;

		const context = result.rows
			.map((r) => `${r.origin} → ${r.destination} | ${r.route_summary}`)
			.join("\n");

		console.log("Context:", context);

		const response = await ollama.chat({
			model: "llama3:8b",
			stream: true,
			options: {
				num_predict: 400, // limit output tokens
				temperature: 0.7, // balance creativity
			},
			messages: [
				{
					role: "system",
					content:
						"You are a travel planner AI. Answer only from the provided routes.",
				},
				{
					role: "user",
					content: `Query: ${prompt}\n\nRelevant routes:\n${context}`,
				},
			],
		});
		for await (const part of response) {
			// buffer += part.message.content;
			res.write(part.message.content);
		}
		console.log("Response from Ollama:", buffer);
		res.end();
	} catch (error) {
		console.error("❌ Ollama SDK error:", error.message);
		res.status(500).json({ error: "Failed to get response from Ollama" });
	}
});

app.get("/api/trip/details", async (req, res) => {
	// const prompt = buildDetailedPrompt(req.query);

	const response = await ollama.chat({
		model: "llama3:latest",
		stream: false,
		messages: [{ role: "user", content: prompt }],
	});

	res.json({ message: response.message.content });
});

app.post("/api/signup", async (req, res) => {
	try {
		const { name, email, password } = req.body;

		const existingTourist = await Tourist.findOne({ email });
		if (existingTourist)
			return res.status(400).json({ message: "Tourist already exists" });

		const hashedPassword = await bcrypt.hash(password, 10);
		const verificationToken = crypto.randomBytes(32).toString("hex");

		const newTourist = new Tourist({
			name,
			email,
			password: hashedPassword,
			verificationToken,
		});

		await newTourist.save();

		res.status(201).json({ message: "Tourist created" });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.post("/api/auth/login", async (req, res) => {
	try {
		const { email, password } = req.body;

		const tourist = await Tourist.findOne({ email });
		if (!tourist)
			return res.status(404).json({ message: "Tourist not found" });
		const isMatch = await bcrypt.compare(password, tourist.password);
		if (!isMatch)
			return res
				.status(400)
				.json({ message: "Invalid email or password" });
		const token = jwt.sign(
			{ id: tourist._id, email: tourist.email },
			process.env.JWT_SECRET,
			{ expiresIn: process.env.JWT_EXPIRES_IN }
		);
		res.json({ message: "Login successful", token });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

app.listen(PORT, () => {
	console.log(`✅ Server is running on http://localhost:${PORT}`);
});

