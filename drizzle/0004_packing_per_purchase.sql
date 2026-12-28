ALTER TABLE "garlic_books"."orders" ADD COLUMN "packing_fixed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."purchases" ADD COLUMN "packing_per_kg" double precision;--> statement-breakpoint
-- Packing is no longer guessed from Settings. It starts at 0 until it is typed for each purchase.
UPDATE "garlic_books"."orders" SET "packing_per_kg" = 0;
