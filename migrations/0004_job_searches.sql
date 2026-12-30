CREATE TABLE `job_searches` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`active` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_searches_one_active` ON `job_searches` (`active`) WHERE "job_searches"."active" = 1;--> statement-breakpoint
ALTER TABLE `applications` ADD `search_id` integer REFERENCES job_searches(id);--> statement-breakpoint
CREATE INDEX `applications_search` ON `applications` (`search_id`);