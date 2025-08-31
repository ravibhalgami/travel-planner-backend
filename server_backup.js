import express from 'express';
import cors from 'cors';
import { Ollama } from 'ollama';
import { buildPrompt } from './affordable-prompt-builder.js';

import fs from 'fs';
import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();


const ollama = new Ollama({ host: 'http://127.0.0.1:11434' });

const app = express();
const PORT = 3000;

app.use(cors({ origin: '*' }));
app.use(express.json());

function extractImageSuggestions(markdown) {
  // const match = markdown.match(/## Image Suggestions\s*\n([\s\S]*?)(?:\n## |\n$)/);
  const regex = /Title:\s*(.+)\s+Description:\s*(.+)\s+Location:\s*(.+)/g;

  const matches = [...markdown.matchAll(regex)];

  return matches.map((m) => ({
    keyword: `${m[1].trim()} ${m[2].trim()} ${m[3].trim()}`
        .toLowerCase()
        .replace(/[^\w\s]/gi, '') // remove punctuation/emojis
        .replace(/\s+/g, ' ')     // normalize whitespace
        .trim()
  }));

}

async function fetchUnsplashImage(keyword) {
  try {
    console.log(keyword);return;
    const response = await axios.get('https://api.unsplash.com/search/photos', {
      params: {
        query: keyword,
        per_page: 1,
      },
      headers: {
        Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`,
      },
    });
    const image = response.data.results[0];
    console.log(image);return;
    return image ? image.urls.small : null;
    // return response.data.results[0].urls.small;
  } catch (error) {
    console.log("Error fetching Unsplash image:", error);
    return null;
  }
}

app.post('/api/generate-trip', async (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Transfer-Encoding', 'chunked');
  res.setHeader('Cache-Control', 'no-cache');
  try {
    const prompt = buildPrompt(req.body);
    // console.log(prompt);return;
    // let fullResponse = '';
    
    
    // console.log('🔍 Generated prompt:', fullResponse);
    const response = await ollama.chat({
      model: 'llama3:latest',
      stream: true,
      messages: [
        { role: 'user', content: prompt }
      ]
    });

    for await (const chunk of response) {
      if (chunk.message?.content) {
        res.write(chunk.message.content);
        // fullResponse += chunk.message.content;
      }
    }
    // fullResponse = await fs.readFileSync('test.txt', 'utf8');
    // // console.log('✅ Response received from Ollama:', fullResponse);
    // // return;
    // // console.log('✅ Response received from Ollama:', fullResponse);
    // const suggestions = await extractImageSuggestions(fullResponse);
    // const images = [];
    // for (const keyword of suggestions) {
    //   const imageUrl = await fetchUnsplashImage(keyword.keyword);
    //   console.log(imageUrl);return;
    //   if (imageUrl) {
    //     images.push({ keyword, imageUrl });
    //   }
    // }
    // res.write(`\n\n## Image Results\n`);
    // res.write(JSON.stringify(images, null, 2));

    res.end();
    // res.json({ plan: response.message.content });
  } catch (error) {
    console.error('❌ Ollama SDK error:', error.message);
    res.status(500).json({ error: 'Failed to get response from Ollama' });
  }
});

app.listen(PORT, () => {
  console.log(`✅ Server is running on http://localhost:${PORT}`);
});
