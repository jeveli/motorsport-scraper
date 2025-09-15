const axios = require('axios');
const cheerio = require('cheerio');
const fs = require('fs'); // Node.js module for interacting with the file system

// --- HELPER FUNCTION FOR GEOCODING ---
// This function takes a location name (e.g., "Jurva") and returns coordinates.
async function getCoordinates(location, apiKey) {
  // We'll skip empty locations or known non-specific ones.
  if (!location || location.toLowerCase() === 'useampia paikkakuntia') {
    return null;
  }
  
  // Using the PositionStack API (you can swap this for another service).
  const url = `http://api.positionstack.com/v1/forward?access_key=${apiKey}&query=${encodeURIComponent(location)}, Finland&limit=1`;
  
  try {
    const response = await axios.get(url);
    const data = response.data.data;
    
    // Check if the API returned a valid result.
    if (data && data.length > 0) {
      return {
        lat: data[0].latitude,
        lon: data[0].longitude,
      };
    }
    console.log(`Could not find coordinates for: ${location}`);
    return null;
  } catch (error) {
    console.error(`Error fetching coordinates for ${location}:`, error.message);
    return null;
  }
}

// --- MAIN SCRAPING FUNCTION ---
async function scrapeAndSave() {
  console.log('Starting scrape...');

  // IMPORTANT: Get the API key you saved in GitHub Secrets.
  const geoApiKey = process.env.GEO_API_KEY;
  if (!geoApiKey) {
    console.error("ERROR: GEO_API_KEY is not set in your GitHub Secrets!");
    return; // Stop the script if the key is missing.
  }

  try {
    const url = 'https://www.autourheilu.fi/kalenterit/kilpailukalenteri/';
    const { data } = await axios.get(url);
    const $ = cheerio.load(data);
    
    const events = [];
    const geocodingPromises = [];

    $('tr.vevent').each((index, element) => {
      const eventRow = $(element);
      const name = eventRow.find('span.summary').text().trim();
      const link = eventRow.find('a').attr('href');
      const location = eventRow.find('td.location').text().trim();
      
      if (name && location) {
        // For each event, we start a geocoding request.
        // We add the request (a "Promise") to an array to run them efficiently.
        const promise = getCoordinates(location, geoApiKey).then(coords => {
          if (coords) { // Only add the event if we found coordinates.
            events.push({
              name: name,
              location: location,
              link: link,
              lat: coords.lat,
              lon: coords.lon,
            });
          }
        });
        geocodingPromises.push(promise);
      }
    });

    // Wait for all the geocoding requests to finish.
    await Promise.all(geocodingPromises);

    // Save the final, complete data to the file.
    fs.writeFileSync('events.json', JSON.stringify(events, null, 2));
    console.log(`Successfully saved ${events.length} events with coordinates to events.json`);

  } catch (error) {
    console.error("Scraping failed:", error);
  }
}

// Run the main function.
scrapeAndSave();
