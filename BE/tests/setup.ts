// Test environment: in-memory SQLite and fixed, test-only secrets.
process.env.NODE_ENV = "test";
process.env.DB_PATH = ":memory:";
process.env.ACCESS_TOKEN_SECRET = "test-access-secret-0123456789abcdef";
process.env.REFRESH_TOKEN_SECRET = "test-refresh-secret-0123456789abcdef";
process.env.RATE_LIMIT_MAX = "1000";
process.env.BCRYPT_ROUNDS = "4";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
