CREATE SCHEMA IF NOT EXISTS "garlic_books";
--> statement-breakpoint
CREATE TABLE "garlic_books"."customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"alt_phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"type" text DEFAULT 'Home' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."expenses" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"category" text NOT NULL,
	"amount" double precision NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"recurring" boolean DEFAULT false NOT NULL,
	"recurring_source_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."mandi_rates" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"mandi" text NOT NULL,
	"rate" double precision NOT NULL,
	"transport_per_kg" double precision DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."orders" (
	"id" serial PRIMARY KEY NOT NULL,
	"bill_no" integer NOT NULL,
	"customer_id" integer NOT NULL,
	"date" date NOT NULL,
	"kg" double precision NOT NULL,
	"rate" double precision NOT NULL,
	"delivery_charge" double precision DEFAULT 0 NOT NULL,
	"delivery_cost" double precision DEFAULT 0 NOT NULL,
	"garlic_cost_per_kg" double precision NOT NULL,
	"packing_per_kg" double precision NOT NULL,
	"labour_per_kg" double precision NOT NULL,
	"pay_status" text DEFAULT 'paid' NOT NULL,
	"amount_paid" double precision DEFAULT 0 NOT NULL,
	"delivery_date" date NOT NULL,
	"delivery_status" text DEFAULT 'to_pack' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"customer_id" integer NOT NULL,
	"date" date NOT NULL,
	"amount" double precision NOT NULL,
	"method" text DEFAULT 'UPI' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."peel_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"worker_id" integer,
	"raw_kg" double precision NOT NULL,
	"peeled_kg" double precision NOT NULL,
	"labour_rate" double precision NOT NULL,
	"paid" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."purchases" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"mandi" text DEFAULT '' NOT NULL,
	"raw_kg" double precision NOT NULL,
	"rate" double precision NOT NULL,
	"tax_pct" double precision NOT NULL,
	"transport_per_kg" double precision NOT NULL,
	"wastage_pct" double precision NOT NULL,
	"raw_cost_per_kg" double precision NOT NULL,
	"peeled_cost_per_kg" double precision NOT NULL,
	"total" double precision NOT NULL,
	"amount_paid" double precision NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."stock_adjustments" (
	"id" serial PRIMARY KEY NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"kg" double precision NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"login" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text DEFAULT 'staff' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_login_unique" UNIQUE("login")
);
--> statement-breakpoint
CREATE TABLE "garlic_books"."workers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "garlic_books"."orders" ADD CONSTRAINT "orders_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "garlic_books"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garlic_books"."payments" ADD CONSTRAINT "payments_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "garlic_books"."customers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "garlic_books"."peel_batches" ADD CONSTRAINT "peel_batches_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "garlic_books"."workers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customers_name_idx" ON "garlic_books"."customers" USING btree ("name");--> statement-breakpoint
CREATE INDEX "expenses_date_idx" ON "garlic_books"."expenses" USING btree ("date");--> statement-breakpoint
CREATE INDEX "orders_date_idx" ON "garlic_books"."orders" USING btree ("date");--> statement-breakpoint
CREATE INDEX "orders_customer_idx" ON "garlic_books"."orders" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "orders_delivery_idx" ON "garlic_books"."orders" USING btree ("delivery_date");