import { google } from 'googleapis';

/**
 * Google Sheets fetcher for personal profile spreadsheet.
 * Uses Service Account auth to read private sheets.
 */

const SHEET_ID = process.env.JERRY_SHEET_ID;
if (!SHEET_ID) {
  throw new Error('JERRY_SHEET_ID env var is required when personal context feature is enabled');
}



// Simple in-memory cache — refreshes every 5 minutes
let cachedProfile: string | null = null;
let cacheExpiry = 0;

async function getSheetsClient() {
  const serviceAccountStr = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountStr) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT not found in environment variables');
  }

  // Strip single quotes if they exist (common in some env setups)
  let cleanedStr = serviceAccountStr.trim();
  if (cleanedStr.startsWith("'") && cleanedStr.endsWith("'")) {
    cleanedStr = cleanedStr.slice(1, -1);
  }

  const credentials = JSON.parse(cleanedStr);
  
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });

  return google.sheets({ version: 'v4', auth });
}

export async function getJerryProfile(): Promise<string> {
  const now = Date.now();
  if (cachedProfile && now < cacheExpiry) return cachedProfile;

  try {
    const sheets = await getSheetsClient();
    
    // 1. Get all sheet (tab) names dynamically with a fallback
    let tabNames: string[] = [];
    try {
      const spreadsheet = await sheets.spreadsheets.get({ spreadsheetId: SHEET_ID });
      tabNames = spreadsheet.data.sheets?.map(s => s.properties?.title).filter(Boolean) as string[] || [];
    } catch (err) {
      console.warn('Dynamic tab discovery failed, using fallback list', err);
      tabNames = [
        'Basic Information', 
        'NEW UPDATED WEEKDAY SCHEDULE', 
        'Behavioral Issues', 
        'Jerry Quirks', 
        'Food/Calories', 
        'Concerns', 
        'Commands', 
        'Toys'
      ];
    }
    
    const sections: string[] = [];

    // 2. Fetch all tabs in parallel
    await Promise.all(
      tabNames.map(async (tabName) => {
        try {
          const response = await sheets.spreadsheets.values.get({
            spreadsheetId: SHEET_ID,
            range: `${tabName}!A1:Z300`, // Increased row count just in case
          });

          const rows = response.data.values;
          if (rows && rows.length > 0) {
            let content = '';
            const lowerTab = tabName.toLowerCase();
            if (lowerTab.includes('info') || lowerTab.includes('profile') || lowerTab.includes('stats')) {
              // These tabs are usually Key-Value pairs. Format as "Property: Value"
              content = rows
                .filter(row => row.length >= 2 && row[0] && row[1])
                .map(row => `${row[0].toString().trim()}: ${row[1].toString().trim()}`)
                .join('\n');
            } else {
              // Other tabs are usually lists or tables. Use pipe format.
              content = rows
                .filter(row => row.some(cell => cell && cell.trim())) // Skip empty rows
                .map(row => row.map(cell => cell ? cell.toString().trim() : '').join(' | '))
                .join('\n');
            }
            sections.push(`### ${tabName}\n${content}`);
          }
        } catch (err) {
          console.warn(`Could not fetch tab "${tabName}":`, err);
        }
      })
    );

    if (sections.length === 0) {
      return "No data found in any Jerry Master Document tabs. Please check that the tabs are correctly named and contain content.";
    }

    cachedProfile = sections.join('\n\n');
    cacheExpiry = now + 5 * 60 * 1000; // 5 minutes
    return cachedProfile;
  } catch (err: any) {
    console.error('Error fetching Jerry profile from Sheets:', err.message);
    return `Error: Could not load Jerry's profile information. (${err.message})`;
  }
}
