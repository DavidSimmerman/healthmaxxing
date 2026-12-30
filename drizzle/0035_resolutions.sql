CREATE TABLE "a1c_labs" (
	"date" text PRIMARY KEY NOT NULL,
	"pct" real NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bible_days" (
	"date" text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "half_excused_since" text;--> statement-breakpoint
-- One-time: from New Year's David wants 155 lb by March 1. Regular cut gets there, so the
-- aggressive cut from the fall competition ends. Mode is editable on Energy, goal weight on Trends.
UPDATE "settings" SET "goal_mode" = 'cut', "goal_weight_kg" = 155 / 2.20462 WHERE "id" = 1;
