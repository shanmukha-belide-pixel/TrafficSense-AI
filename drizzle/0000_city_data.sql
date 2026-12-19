CREATE TABLE IF NOT EXISTS city_profiles (
  city TEXT PRIMARY KEY NOT NULL,
  dataset TEXT NOT NULL,
  record TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS weather_readings (
  city TEXT NOT NULL,
  measured INTEGER NOT NULL,
  rainfall REAL NOT NULL,
  temperature REAL NOT NULL,
  PRIMARY KEY(city, measured)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS scenario_runs (
  id TEXT PRIMARY KEY NOT NULL,
  city TEXT NOT NULL,
  created INTEGER NOT NULL,
  scenario TEXT NOT NULL,
  seed INTEGER NOT NULL,
  stopped REAL NOT NULL,
  processed INTEGER NOT NULL,
  avg_wait REAL NOT NULL
);
