CREATE TABLE review_archives (
  id TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
  kind TEXT NOT NULL CHECK(kind IN ('plan','review')),
  saved_at TEXT NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX archive_owner_time ON review_archives(owner, saved_at DESC);
