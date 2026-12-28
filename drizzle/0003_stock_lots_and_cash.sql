CREATE TABLE "garlic_books"."cash_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"amount" double precision NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "garlic_books"."closings" ADD COLUMN "raw_lots" jsonb;--> statement-breakpoint
ALTER TABLE "garlic_books"."closings" ADD COLUMN "peeled_lots" jsonb;--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" DROP COLUMN "porter_bill";