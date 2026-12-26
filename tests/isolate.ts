// Override shell variables and dotenv before any test file opens a connection.
Object.assign(process.env, {
  DATABASE_URL: '',
  REDIS_URL: '',
  SQLITE_PATH: ':memory:',
  GROQ_API_KEY: '',
  VAPID_PUBLIC: '',
  VAPID_PRIVATE: '',
  VAPID_SUBJECT: '',
  NODE_ENV: 'test',
  SEED: '73',
})
