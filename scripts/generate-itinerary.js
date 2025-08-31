// fullHourlyTravelPlanner.js

const travelData = {
  cities: {
    Bhuj: {
      attractions: [
        { name: "Aina Mahal", rank: 1, duration: 2 },
        { name: "Prag Mahal", rank: 2, duration: 2 },
        { name: "Kutch Museum", rank: 3, duration: 1.5 },
        { name: "Bhujodi Village", rank: 4, duration: 1 }
      ],
      hotels: ["Hotel Prince", "Hotel Mangalam"]
    },
    Mandvi: {
      attractions: [
        { name: "Mandvi Beach", rank: 1, duration: 2 },
        { name: "Vijay Vilas Palace", rank: 2, duration: 2 },
        { name: "Windmills", rank: 3, duration: 1 },
        { name: "Shipyard", rank: 4, duration: 1 }
      ],
      hotels: ["Mandvi Beach Resort"]
    },
    Rann: {
      attractions: [
        { name: "White Rann", rank: 1, duration: 3 },
        { name: "Kalo Dungar", rank: 2, duration: 2 },
        { name: "Handicraft Villages", rank: 3, duration: 1 },
        { name: "Banni Grasslands", rank: 4, duration: 1.5 }
      ],
      hotels: ["Rann Utsav Tent City"]
    }
  },
  travel: {
    "Ahmedabad->Bhuj": 8,
    "Bhuj->Mandvi": 1.5,
    "Mandvi->Rann": 3,
    "Rann->Bhuj": 4,
    "Bhuj->Ahmedabad": 8
  }
};

const START_HOUR = 8;
const HOURS_PER_DAY = 10;

function prioritizeAttractions(attractions) {
  return attractions.sort((a, b) => a.rank - b.rank);
}

// Schedule attractions within available hours
function scheduleActivities(attractions, availableHours) {
  let scheduled = [];
  let hoursLeft = availableHours;
  for (const attr of attractions) {
    if (attr.duration <= hoursLeft) {
      scheduled.push(attr);
      hoursLeft -= attr.duration;
    } else {
      break;
    }
  }
  return scheduled;
}

function formatTime(hourDecimal) {
  const h = Math.floor(hourDecimal);
  const m = Math.round((hourDecimal - h) * 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

function generateFullHourlyItinerary(source, destinations, totalDays) {
  let itinerary = [];
  let dayCounter = 1;
  let remainingDays = totalDays;
  const selectedDestinations = destinations.slice(0, totalDays);

  let currentHour = START_HOUR;

  // Travel to first city
  const firstDest = selectedDestinations[0];
  const firstTravelKey = `${source}->${firstDest}`;
  if (travelData.travel[firstTravelKey]) {
    const travelDuration = travelData.travel[firstTravelKey];
    itinerary.push({
      day: dayCounter,
      start: formatTime(currentHour),
      end: formatTime(currentHour + travelDuration),
      activity: `Travel from ${source} to ${firstDest} (${travelDuration} hrs)`
    });
    currentHour += travelDuration;
    dayCounter++;
    remainingDays--;
    currentHour = START_HOUR;
  }

  // Loop through destinations except last
  for (let i = 0; i < selectedDestinations.length - 1 && remainingDays > 1; i++) {
    const city = selectedDestinations[i];
    const cityData = travelData.cities[city];
    if (!cityData) continue;

    const attractionsToday = scheduleActivities(prioritizeAttractions(cityData.attractions), HOURS_PER_DAY);

    // Schedule attractions with start/end times
    let hour = START_HOUR;
    for (const attr of attractionsToday) {
      itinerary.push({
        day: dayCounter,
        start: formatTime(hour),
        end: formatTime(hour + attr.duration),
        activity: `Visit ${attr.name} in ${city}`
      });
      hour += attr.duration;
    }
    itinerary.push({
      day: dayCounter,
      start: formatTime(hour),
      end: formatTime(hour),
      activity: `Stay at: ${cityData.hotels.join(", ")}`
    });

    dayCounter++;
    remainingDays--;

    // Travel to next city
    const nextCity = selectedDestinations[i + 1];
    const travelKey = `${city}->${nextCity}`;
    if (travelData.travel[travelKey]) {
      const travelDuration = travelData.travel[travelKey];
      itinerary.push({
        day: dayCounter,
        start: formatTime(START_HOUR),
        end: formatTime(START_HOUR + travelDuration),
        activity: `Travel from ${city} to ${nextCity} (${travelDuration} hrs)`
      });
      dayCounter++;
      remainingDays--;
    }
  }

  // Last day: attractions + return travel
  const lastCity = selectedDestinations[selectedDestinations.length - 1];
  const returnKey = `${lastCity}->${source}`;
  const travelHours = travelData.travel[returnKey] || 0;

  const availableHours = Math.max(0, HOURS_PER_DAY - travelHours);
  const lastDayAttractions = scheduleActivities(prioritizeAttractions(travelData.cities[lastCity].attractions), availableHours);

  let hour = START_HOUR;
  for (const attr of lastDayAttractions) {
    itinerary.push({
      day: dayCounter,
      start: formatTime(hour),
      end: formatTime(hour + attr.duration),
      activity: `Visit ${attr.name} in ${lastCity}`
    });
    hour += attr.duration;
  }

  // Return travel
  if (travelHours > 0) {
    itinerary.push({
      day: dayCounter,
      start: formatTime(hour),
      end: formatTime(hour + travelHours),
      activity: `Return from ${lastCity} to ${source} (${travelHours} hrs)`
    });
  }

  return itinerary;
}

// Example usage
const sourceCity = "Ahmedabad";
const destinationCities = ["Bhuj", "Mandvi", "Rann"];
const totalTripDays = 3;

const plan = generateFullHourlyItinerary(sourceCity, destinationCities, totalTripDays);

console.log("=== Full Hourly Ranked Travel Plan ===");
plan.forEach(item => {
  console.log(`Day ${item.day} [${item.start} - ${item.end}]: ${item.activity}`);
});
