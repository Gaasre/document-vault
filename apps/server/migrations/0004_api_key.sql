-- The API key a dashboard reads the stats with. Only a seed is stored; the key is worked
-- out from it and the vault's secret.
CREATE TABLE `api_key` (
	`id` integer PRIMARY KEY NOT NULL,
	`seed` text NOT NULL,
	`created_at` integer NOT NULL
);
