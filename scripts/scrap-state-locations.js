import axios from "axios";
import * as cheerio from "cheerio";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();
const prisma = new PrismaClient();

// -------------------- DB Helpers --------------------
async function savePageData(title, lead, url) {
	return await prisma.page.upsert({
		where: { url },
		update: { lead },
		create: { title, lead, url },
	});
}

async function savePageSection(sections) {
	if (!sections.length) return;
	await prisma.pageSection.createMany({
		data: sections,
		skipDuplicates: true,
	});
}

async function saveLocation(locationData, type = "STATE") {
	try {
		const { location, latitude, longitude, parentId } = locationData;
		return await prisma.location.upsert({
			where: { name: location },
			update: {},
			create: {
				name: location,
				type,
				parentId: parentId ?? 0,
				latitude: latitude ? parseFloat(latitude) : 22.6708, // default, adjust if needed
				longitude: longitude ? parseFloat(longitude) : 71.5724,
			},
		});
	} catch (error) {
		console.log(locationData, error);
	}
}

// -------------------- Scraper Helpers --------------------
function prepareSectionContent(section, content, $, type = "CITY") {
	const subsections = [];

	content.each((i, el) => {
		const $el = $(el);
		const h3 = $el.find("h3");
		if (h3.length) {
			const subsectionTitle = h3.text().trim();
			console.log(subsectionTitle);
			let subsectionContent = "";
			$el.find("p, li, figcaption").each((j, subEl) => {
				subsectionContent += $(subEl).text().trim() + "\n\n";
			});
			subsections.push({
				title: subsectionTitle,
				content: subsectionContent.trim(),
			});
		} else if (["Buy", "Eat"].includes(section)) {
			subsections.push({ title: section, content: $el.text().trim() });
		} else if (section == "Cities" && type == "DISTRICT") {
			$el.find("li").each((j, subEl) => {
				const citiInfo = $(subEl).find("span.vcard").attr("data-mw");
				if (citiInfo) {
					const parsed = JSON.parse(citiInfo);
					const params = parsed.parts[0].template.params;
					const title = params["name"]["wt"];
					const match = title.match(/\[\[(.*?)\]\]/);
					subsections.push({
						latitude: params["lat"]?.["wt"] ?? null,
						longitude: params["long"]?.["wt"] ?? null,
						title: match?.[1] ?? null,
					});
				}
			});
		}
	});

	return subsections;
}

// -------------------- Recursive Scraper --------------------
const scrapSection = ["Get in", "Get around", "See", "Do", "Buy", "Eat"];

async function scrapPageRecursive(regionInfo, type = "CITY") {
	try {
		// console.log(regionInfo);
		const url = `${
			process.env.WIKIVOYAGE_BASE_URL
		}${regionInfo.pageName.replace(/\s+/g, "_")}`;
		const { data } = await axios.get(url);
		const $ = cheerio.load(data);
		if (type == "DISTRICT") {
			$(".mw-heading h2").each((i, el) => {
				const sectionTitle = $(el).text().trim();
				if (sectionTitle != "Cities") return;
				const sectionSiblings = $(el).parent().nextUntil("h2");
				const sectionContent = prepareSectionContent(
					sectionTitle,
					sectionSiblings,
					$,
					type
				);
				// console.log(regionInfo);
				if (sectionContent) {
					const location = prisma.location.findFirst({
						where: { name: regionInfo.pageName },
						select: { id: true },
					});
					// console.log(location.id);
					for (const city of sectionContent) {
						const locationData = {
							location: city.title,
							latitude: city.latitude,
							longitude: city.longitude,
							parentId: location?.id ?? 0,
						};
						saveLocation(locationData, "CITY");
					}
				}
			});
		}

		// Extract page title and lead
		const title = $("#firstHeading").text().trim();
		const lead = $("p").first().text().trim();
		const page = await savePageData(title, lead, url);
		// if (isState) {
		const latitude = "22.6708";
		const longitude = "71.5724";
		// }
		// Save location
		console.log(regionInfo.pageName);
		let parentId = 0;
		if (type != "STATE") {
			const location = await prisma.location.findFirst({
				where: { name: title },
				select: { id: true },
			});
			parentId = location?.id ?? null;
			// console.log(location);
		}
		const locationData = {
			location: title,
			parentId: parentId,
			latitude: latitude,
			longitude: longitude,
		};
		await saveLocation(locationData, type);

		// Extract regions (only for state pages)
		const regions = [];
		if (type == "STATE") {
			const regionScrape = $("#region_list").attr("data-mw");
			if (regionScrape) {
				const parsed = JSON.parse(regionScrape);
				const params = parsed.parts[0].template.params;
				for (const key of Object.keys(params)) {
					if (/^region\d+name$/.test(key)) {
						const raw = params[key].wt;
						const match = raw.match(/\[\[(.*?)\]\]/);
						if (match) {
							const regionName = match[1];
							regions.push({ name: regionName, pageName: regionInfo.pageName });
						}
					}
				}
			}
		}
		// Extract sections
		// const sections = [];
		// $(".mw-heading h2").each((i, el) => {
		// 	const sectionTitle = $(el).text().trim();
		// 	if (!scrapSection.includes(sectionTitle)) return;

		// 	const sectionSiblings = $(el).parent().nextUntil("h2");
		// 	const sectionContent = prepareSectionContent(
		// 		sectionTitle,
		// 		sectionSiblings,
		// 		$
		// 	);

		// 	if (sectionTitle) {
		// 		sections.push({
		// 			pageId: page.id,
		// 			title: sectionTitle,
		// 			order: i + 1,
		// 			content: sectionContent,
		// 		});
		// 	}
		// });

		// await savePageSection(sections);

		// Recursively scrape all regions/cities
		for (const region of regions) {
			await scrapPageRecursive(region, "DISTRICT");
		}
		const sections = [];
		return { page, sections, regions };
	} catch (error) {
		console.error(`Error scraping page ${regionInfo.pageName}:`, error);
		return null;
	}
}

// -------------------- Run Scraper --------------------
const region = { name: "Gujarat", pageName: "Gujarat" };
scrapPageRecursive(region, "STATE")
	.then(() => console.log("Scraping completed"))
	.catch((err) => console.error(err));
