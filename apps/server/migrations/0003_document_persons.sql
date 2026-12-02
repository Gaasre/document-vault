-- A document can belong to several persons: who it belongs to moves from document.person_id
-- to its own table, and every saved document keeps the person it had.
CREATE TABLE `document_person` (
	`document_id` text NOT NULL,
	`person_id` text NOT NULL,
	PRIMARY KEY(`document_id`, `person_id`),
	FOREIGN KEY (`document_id`) REFERENCES `document`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `document_person_person_idx` ON `document_person` (`person_id`);--> statement-breakpoint
INSERT INTO `document_person` (`document_id`, `person_id`) SELECT `id`, `person_id` FROM `document`;--> statement-breakpoint
-- SQLite cannot drop a column that is a foreign key, so the table is rebuilt without it. The server
-- runs migrations with foreign keys off (see migrateDatabase): dropping the old table must not
-- delete the files, tags and persons that point at it.
CREATE TABLE `__new_document` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`type_id` text NOT NULL,
	`date` text,
	`added_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`type_id`) REFERENCES `doc_type`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`added_by`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_document`("id", "title", "type_id", "date", "added_by", "created_at", "updated_at") SELECT "id", "title", "type_id", "date", "added_by", "created_at", "updated_at" FROM `document`;--> statement-breakpoint
DROP TABLE `document`;--> statement-breakpoint
ALTER TABLE `__new_document` RENAME TO `document`;--> statement-breakpoint
CREATE INDEX `document_type_idx` ON `document` (`type_id`);
