CREATE TABLE `application_notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application_id` integer NOT NULL,
	`author` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `application_notes_application` ON `application_notes` (`application_id`);--> statement-breakpoint
CREATE TABLE `applications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company` text DEFAULT '' NOT NULL,
	`role` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`salary` text DEFAULT '' NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`link_key` text,
	`state` text DEFAULT 'lead' NOT NULL,
	`needs_me` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`archived_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `applications_link_key` ON `applications` (`link_key`);--> statement-breakpoint
CREATE INDEX `applications_state` ON `applications` (`state`);--> statement-breakpoint
ALTER TABLE `events` ADD `application_id` integer REFERENCES applications(id);--> statement-breakpoint
CREATE INDEX `events_application` ON `events` (`application_id`);