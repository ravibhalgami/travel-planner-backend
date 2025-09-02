import axios from "axios";
import * as cheerio from "cheerio";
import dotenv from "dotenv";
import { PrismaClient } from "@prisma/client";

dotenv.config();
const prisma = new PrismaClient();

// -------------------- DB Helpers --------------------
async function savePageData(title, lead, url) {
	return prisma.page.upsert({
		where: { url },
		update: { lead },
		create: { title, lead, url },
	});
}

async function savePageSection(sections) {
	if (sections.length === 0) return;
	await prisma.pageSection.createMany({
		data: sections,
		skipDuplicates: true,
	});
}

async function saveLocation(locationData, type = "STATE") {
	const { location, latitude, longitude, parentId } = locationData;
	try {
		const locationRes = await prisma.location.upsert({
			where: { name: location },
			create: {
				name: location,
				type,
				latitude: latitude || null,
				longitude: longitude || null,
				parentId: parentId ?? null,
			},
			update: {
				type,
				latitude: latitude || null,
				longitude: longitude || null,
				parentId: parentId ?? null,
			},
		});

		// Update PostGIS geometry
		if (latitude && longitude) {
			await prisma.$executeRawUnsafe(
				`
				UPDATE "Location"
				SET coordinates = ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326)
				WHERE id = $3
				`,
				longitude, // X
				latitude, // Y
				locationRes.id
			);
		}

		return locationRes;
	} catch (error) {
		console.error("Error saving location:", locationData, error);
	}
}

// -------------------- Scraper Helpers --------------------
function extractSubsections(section, content, $, type = "CITY") {
	const subsections = [];

	content.each((_, el) => {
		const $el = $(el);
		const h3 = $el.find("h3");

		if (h3.length) {
			// Subsection with <h3>
			const subsectionTitle = h3.text().trim();
			let subsectionContent = "";
			$el.find("p, li, figcaption").each((__, subEl) => {
				subsectionContent += $(subEl).text().trim() + "\n\n";
			});
			subsections.push({
				title: subsectionTitle,
				content: subsectionContent.trim(),
			});
		} else if (["Buy", "Eat"].includes(section)) {
			// Simple Buy/Eat sections
			subsections.push({ title: section, content: $el.text().trim() });
		} else if (section === "Cities" && type === "DISTRICT") {
			// Special case: city list in districts
			$el.find("li").each((__, subEl) => {
				const citiInfo = $(subEl).find("span.vcard").attr("data-mw");
				if (citiInfo) {
					const parsed = JSON.parse(citiInfo);
					const params = parsed.parts[0].template.params;
					const rawTitle = params["name"]?.["wt"];
					const match = rawTitle?.match(/\[\[(.*?)\]\]/);
					subsections.push({
						title: match?.[1] ?? null,
						latitude: params["lat"]?.["wt"] ?? null,
						longitude: params["long"]?.["wt"] ?? null,
					});
				}
			});
		}
	});

	return subsections;
}

function extractRegions($, information, parentId) {
	const regions = [];
	const regionScrape = $("#region_list").attr("data-mw");
	if (!regionScrape) return regions;

	const parsed = JSON.parse(regionScrape);
	const params = parsed.parts[0].template.params;
	for (const key of Object.keys(params)) {
		if (/^region\d+name$/.test(key)) {
			const raw = params[key].wt;
			const match = raw.match(/\[\[(.*?)\]\]/);
			if (match) {
				regions.push({
					name: match[1],
					pageName: information.pageName,
					parentId,
				});
			}
		}
	}
	return regions;
}

function extractSections($, pageId) {
	const scrapSections = ["Get in", "Get around", "See", "Do", "Buy", "Eat"];
	const sections = [];

	$(".mw-heading h2").each((i, el) => {
		const sectionTitle = $(el).text().trim();
		if (!scrapSections.includes(sectionTitle)) return;

		const sectionSiblings = $(el).parent().nextUntil("h2");
		const sectionContent = extractSubsections(sectionTitle, sectionSiblings, $);

		if (sectionTitle) {
			sections.push({
				pageId,
				title: sectionTitle,
				order: i + 1,
				content: sectionContent,
			});
		}
	});

	return sections;
}

// -------------------- Recursive Scraper --------------------
async function scrapPageRecursive(information, type = "CITY") {
	try {
		const url = `${
			process.env.WIKIVOYAGE_BASE_URL
		}${information.pageName.replace(/\s+/g, "_")}`;
		const { data } = await axios.get(url);
		const $ = cheerio.load(data);

		// --- Handle District Pages ---
		if (type === "DISTRICT") {
			const districtInfo = await saveLocation(
				{ location: information.name, parentId: information?.parentId ?? null },
				"DISTRICT"
			);

			// Scrape "Cities" inside district
			const tasks = [];
			$(".mw-heading h2").each((_, el) => {
				if ($(el).text().trim() !== "Cities") return;
				const sectionSiblings = $(el).parent().nextUntil("h2");
				const sectionContent = extractSubsections(
					"Cities",
					sectionSiblings,
					$,
					"DISTRICT"
				);

				if (sectionContent.length) {
					tasks.push(
						Promise.all(
							sectionContent.map((city) =>
								saveLocation(
									{
										location: city.title,
										latitude: city.latitude,
										longitude: city.longitude,
										parentId: districtInfo?.id ?? null,
									},
									"CITY"
								)
							)
						)
					);
				}
			});
			await Promise.all(tasks);
		}

		// --- Save Page ---
		const title = $("#firstHeading").text().trim();
		const lead = $("p").first().text().trim();
		const page = await savePageData(title, lead, url);

		// --- Save Location ---
		const existingLocation =
			type !== "STATE"
				? await prisma.location.findFirst({
						where: { name: title },
						select: { id: true },
				  })
				: null;

		const locationData = {
			location: title,
			parentId: existingLocation?.id ?? null,
			latitude: information.latitude ?? null,
			longitude: information.longitude ?? null,
		};
		const locationResponse = await saveLocation(locationData, type);

		// --- Extract Regions ---
		const regions =
			type === "STATE"
				? extractRegions($, information, locationResponse.id)
				: [];

		// --- Extract Sections ---
		const sections = extractSections($, page.id);
		await savePageSection(sections);

		// --- Recurse into regions ---
		for (const region of regions) {
			await scrapPageRecursive(region, "DISTRICT");
		}

		return { page, sections, regions };
	} catch (error) {
		console.error(`Error scraping page ${information.pageName}:`, error);
		return null;
	}
}

// -------------------- Run Scraper --------------------
(async () => {
	const stateInfo = {
		name: "Gujarat",
		pageName: "Gujarat",
		latitude: 22.6708,
		longitude: 71.5724,
	};

	await scrapPageRecursive(stateInfo, "STATE");
	console.log("Scraping completed ✅");
})();
