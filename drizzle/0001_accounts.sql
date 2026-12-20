CREATE TABLE study_users (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  verifier TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE study_sessions (
  digest TEXT PRIMARY KEY NOT NULL,
  owner TEXT NOT NULL,
  username TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX study_session_expiry ON study_sessions(expires);
--> statement-breakpoint
CREATE TABLE study_challenges (
  id TEXT PRIMARY KEY NOT NULL,
  proof TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX study_challenge_expiry ON study_challenges(expires);
--> statement-breakpoint
CREATE TABLE study_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  attempts INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX study_limit_expiry ON study_limits(expires);
