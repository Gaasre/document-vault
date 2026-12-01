CREATE TABLE `doc_type` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `doc_type_name_key_unique` ON `doc_type` (`name_key`);--> statement-breakpoint
CREATE TABLE `document` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`person_id` text NOT NULL,
	`type_id` text NOT NULL,
	`date` text,
	`added_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`person_id`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`type_id`) REFERENCES `doc_type`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`added_by`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `document_person_idx` ON `document` (`person_id`);--> statement-breakpoint
CREATE INDEX `document_type_idx` ON `document` (`type_id`);--> statement-breakpoint
CREATE TABLE `document_tag` (
	`document_id` text NOT NULL,
	`tag_id` text NOT NULL,
	PRIMARY KEY(`document_id`, `tag_id`),
	FOREIGN KEY (`document_id`) REFERENCES `document`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `document_tag_tag_idx` ON `document_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `file` (
	`id` text PRIMARY KEY NOT NULL,
	`document_id` text,
	`position` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`media_type` text NOT NULL,
	`sha256` text NOT NULL,
	`preview_status` text DEFAULT 'none' NOT NULL,
	`page_count` integer DEFAULT 0 NOT NULL,
	`uploaded_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`document_id`) REFERENCES `document`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`uploaded_by`) REFERENCES `person`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `file_document_idx` ON `file` (`document_id`,`position`);--> statement-breakpoint
CREATE INDEX `file_unattached_idx` ON `file` (`created_at`) WHERE document_id IS NULL;--> statement-breakpoint
CREATE TABLE `tag` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tag_name_key_unique` ON `tag` (`name_key`);--> statement-breakpoint
CREATE TABLE `job` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`subject_id` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`run_after` integer NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `job_due_idx` ON `job` (`status`,`run_after`);--> statement-breakpoint
CREATE TABLE `person` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`user_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `person_name_key_unique` ON `person` (`name_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `person_user_id_unique` ON `person` (`user_id`);--> statement-breakpoint
-- The default document types. Members add their own beside them.
INSERT INTO `doc_type` (`id`, `name`, `name_key`, `created_at`) VALUES
  ('01a22ee6-b000-74ff-9594-a425e76bc9e4', 'Invoice', 'invoice', 1796083200000),
  ('01a22ee6-b000-7500-87bd-71a6a05ef162', 'Contract', 'contract', 1796083200000),
  ('01a22ee6-b000-7501-a191-defceebd60f9', 'ID', 'id', 1796083200000),
  ('01a22ee6-b000-7502-952d-50b6b699ff4a', 'Payslip', 'payslip', 1796083200000),
  ('01a22ee6-b000-7503-9478-4de3f447e288', 'Tax', 'tax', 1796083200000),
  ('01a22ee6-b000-7504-8fbe-e89e26a25384', 'Medical', 'medical', 1796083200000),
  ('01a22ee6-b000-7505-a768-38fd16f78923', 'Insurance', 'insurance', 1796083200000),
  ('01a22ee6-b000-7506-ad0b-aa39306f14d9', 'Other', 'other', 1796083200000);--> statement-breakpoint
-- Everyone who could already sign in becomes a person with that sign-in.
-- lower() folds only ASCII letters, which is enough for these few names. Accounts
-- could share a name and persons cannot, so a repeated name gets its id in the key.
INSERT INTO `person` (`id`, `name`, `name_key`, `user_id`, `created_at`)
SELECT `id`, `name`,
  CASE WHEN row_number() OVER (PARTITION BY lower(`name`) ORDER BY `created_at`, `id`) = 1
    THEN lower(`name`) ELSE lower(`name`) || ' ' || `id` END,
  `id`, `created_at`
FROM `user`;
