ALTER TABLE "widgets" ALTER COLUMN "x" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "widgets" ALTER COLUMN "y" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "widgets" ALTER COLUMN "width" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "widgets" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "widgets" ADD COLUMN "col_span" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "widgets" ADD COLUMN "row_span" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "widgets" ADD COLUMN "hidden" boolean DEFAULT false NOT NULL;