// Kept in sync with drizzle/0000_city_data.sql by data-tests.mjs.
export const statements = [
  "CREATE TABLE IF NOT EXISTS city_profiles (\n  city TEXT PRIMARY KEY NOT NULL,\n  dataset TEXT NOT NULL,\n  record TEXT NOT NULL\n);",
  "CREATE TABLE IF NOT EXISTS weather_readings (\n  city TEXT NOT NULL,\n  measured INTEGER NOT NULL,\n  rainfall REAL NOT NULL,\n  temperature REAL NOT NULL,\n  PRIMARY KEY(city, measured)\n);",
  "CREATE TABLE IF NOT EXISTS scenario_runs (\n  id TEXT PRIMARY KEY NOT NULL,\n  city TEXT NOT NULL,\n  created INTEGER NOT NULL,\n  scenario TEXT NOT NULL,\n  seed INTEGER NOT NULL,\n  stopped REAL NOT NULL,\n  processed INTEGER NOT NULL,\n  avg_wait REAL NOT NULL\n);"
]
