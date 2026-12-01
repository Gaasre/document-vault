CREATE TABLE `file_text` (
	`file_id` text PRIMARY KEY NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`file_id`) REFERENCES `file`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `file` ADD `text_status` text DEFAULT 'none' NOT NULL;--> statement-breakpoint
-- Search: one row per document with its title, tags, person, type and the text inside its files,
-- folded by the server's normalize step before it is written (ADR 11). drizzle-kit cannot write
-- virtual tables, so this one is written by hand. The server fills it for existing documents on start.
CREATE VIRTUAL TABLE `document_search` USING fts5(
  `document_id` UNINDEXED,
  `title`,
  `tags`,
  `person`,
  `type`,
  `body`,
  tokenize = 'unicode61 remove_diacritics 0'
);
--> statement-breakpoint
-- Files saved before the vault read text: read it now, in the background like any new file.
UPDATE `file` SET `text_status` = 'pending'
WHERE `document_id` IS NOT NULL
  AND `media_type` IN ('application/pdf', 'image/jpeg', 'image/png', 'image/heic');
--> statement-breakpoint
INSERT INTO `job` (`id`, `kind`, `subject_id`, `status`, `attempts`, `run_after`, `created_at`, `updated_at`)
SELECT lower(hex(randomblob(16))), 'text', `id`, 'queued', 0, `now`, `now`, `now`
FROM `file`, (SELECT CAST(strftime('%s', 'now') AS INTEGER) * 1000 AS `now`)
WHERE `text_status` = 'pending';
