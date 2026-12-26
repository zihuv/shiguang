UPDATE `files` SET `ext` = LOWER(`ext`) WHERE `ext` != LOWER(`ext`);--> statement-breakpoint
DROP INDEX `idx_files_active_order`;--> statement-breakpoint
DROP INDEX `idx_files_folder_active_order`;--> statement-breakpoint
DROP INDEX `idx_files_active_imported`;--> statement-breakpoint
DROP INDEX `idx_files_active_modified`;--> statement-breakpoint
DROP INDEX `idx_files_active_created`;--> statement-breakpoint
DROP INDEX `idx_files_active_size`;--> statement-breakpoint
DROP INDEX `idx_files_active_last_accessed`;--> statement-breakpoint
DROP INDEX `idx_files_active_folder_imported`;--> statement-breakpoint
CREATE INDEX `idx_files_active_imported` ON `files` ("imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null);--> statement-breakpoint
CREATE INDEX `idx_files_active_modified` ON `files` ("modified_at" DESC,"imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null);--> statement-breakpoint
CREATE INDEX `idx_files_active_created` ON `files` ("created_at" DESC,"imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null);--> statement-breakpoint
CREATE INDEX `idx_files_active_size` ON `files` ("size" DESC,"imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null);--> statement-breakpoint
CREATE INDEX `idx_files_active_last_accessed` ON `files` ("last_accessed_at" DESC,"imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null and "files"."last_accessed_at" is not null);--> statement-breakpoint
CREATE INDEX `idx_files_active_folder_imported` ON `files` (`folder_id`,"imported_at" DESC,`id`) WHERE ("files"."deleted_at" is null and "files"."missing_at" is null);--> statement-breakpoint
DROP INDEX `idx_tags_root_name_unique`;--> statement-breakpoint
DROP INDEX `idx_tags_child_name_unique`;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_tags_root_name_unique` ON `tags` (`name`) WHERE "tags"."parent_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_tags_child_name_unique` ON `tags` (`parent_id`,`name`) WHERE "tags"."parent_id" is not null;