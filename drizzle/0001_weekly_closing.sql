CREATE TABLE "garlic_books"."closings" (
	"id" serial PRIMARY KEY NOT NULL,
	"from_date" date NOT NULL,
	"to_date" date NOT NULL,
	"given_kg" double precision NOT NULL,
	"peeled_kg" double precision NOT NULL,
	"raw_used_kg" double precision NOT NULL,
	"loss_kg" double precision NOT NULL,
	"loss_pct" double precision NOT NULL,
	"ratio_pct" double precision NOT NULL,
	"garlic_per_kg" double precision NOT NULL,
	"labour_per_kg" double precision NOT NULL,
	"sold_kg" double precision NOT NULL,
	"spoiled_kg" double precision NOT NULL,
	"spoilage_cost" double precision NOT NULL,
	"closing_raw_kg" double precision NOT NULL,
	"closing_raw_value" double precision NOT NULL,
	"closing_peeled_kg" double precision NOT NULL,
	"closing_peeled_garlic" double precision NOT NULL,
	"closing_peeled_labour" double precision NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "closings_to_date_unique" UNIQUE("to_date")
);
--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD COLUMN "porter_bill" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD COLUMN "b2b" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD COLUMN "cost_status" text DEFAULT 'old' NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."peel_batches" ADD COLUMN "returned_kg" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."peel_batches" ADD COLUMN "repeat" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."peel_batches" ADD COLUMN "pay" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "garlic_books"."stock_adjustments" ADD COLUMN "closing_id" integer;--> statement-breakpoint
-- Work saved before this version was paid per peeled kg. Keep those wages as they were.
UPDATE "garlic_books"."peel_batches" SET "pay" = "peeled_kg" * "labour_rate";--> statement-breakpoint
UPDATE "garlic_books"."orders" o SET "porter_bill" = o."delivery_cost", "b2b" = c."type" IN ('Hotel', 'Distributor') FROM "garlic_books"."customers" c WHERE c."id" = o."customer_id";
