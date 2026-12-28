ALTER TABLE "garlic_books"."closings" ADD COLUMN "labour_paid" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD COLUMN "garlic_fixed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD COLUMN "labour_fixed" boolean DEFAULT false NOT NULL;