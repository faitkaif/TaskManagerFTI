import test from 'node:test'
import assert from 'node:assert/strict'
import { ConfigError, loadConfig } from './config.js'

const valid = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' }

function jwtWithRole(role: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'HS256' })}.${part({ role })}.signature`
}

test('значения по умолчанию для PORT и FRONTEND_ORIGIN', () => {
  assert.deepEqual(loadConfig(valid), {
    supabaseUrl: valid.SUPABASE_URL, supabasePublishableKey: valid.SUPABASE_PUBLISHABLE_KEY,
    port: 3000, host: '0.0.0.0', frontendOrigin: 'http://localhost:5173',
  })
  assert.equal(loadConfig({ ...valid, PORT: '', FRONTEND_ORIGIN: '' }).port, 3000)
  assert.equal(loadConfig({ ...valid, SUPABASE_PUBLISHABLE_KEY: jwtWithRole('anon') }).port, 3000)
})

test('обязательные переменные: понятная ошибка без значений', () => {
  assert.throws(() => loadConfig({}), (error: unknown) => error instanceof ConfigError
    && error.message.includes('SUPABASE_URL') && error.message.includes('SUPABASE_PUBLISHABLE_KEY'))
  assert.throws(() => loadConfig({ ...valid, SUPABASE_URL: 'ftp://leak-value' }),
    (error: unknown) => error instanceof ConfigError && !error.message.includes('leak-value'))
  assert.throws(() => loadConfig({ ...valid, PORT: '70000' }), ConfigError)
})

test('секретный ключ и service_role отклоняются', () => {
  for (const key of ['sb_secret_leak-value', jwtWithRole('service_role')]) {
    assert.throws(() => loadConfig({ ...valid, SUPABASE_PUBLISHABLE_KEY: key }),
      (error: unknown) => error instanceof ConfigError && !error.message.includes('leak-value')
        && !error.message.includes(key))
  }
})

test('HOST: по умолчанию 0.0.0.0, можно задать', () => {
  assert.equal(loadConfig({ ...valid, HOST: '' }).host, '0.0.0.0')
  assert.equal(loadConfig({ ...valid, HOST: '127.0.0.1' }).host, '127.0.0.1')
})

test('FRONTEND_ORIGIN обязателен в production', () => {
  const production = { ...valid, NODE_ENV: 'production' }
  assert.throws(() => loadConfig(production),
    (error: unknown) => error instanceof ConfigError && error.message.includes('FRONTEND_ORIGIN'))
  assert.equal(loadConfig({ ...production, FRONTEND_ORIGIN: 'https://site.example' }).frontendOrigin, 'https://site.example')
})

test('FRONTEND_ORIGIN с путём или завершающим / отклоняется без значения', () => {
  for (const value of ['https://leak-value.example/', 'https://leak-value.example/app', 'leak-value', 'ftp://leak-value.example']) {
    assert.throws(() => loadConfig({ ...valid, FRONTEND_ORIGIN: value }),
      (error: unknown) => error instanceof ConfigError && error.message.includes('FRONTEND_ORIGIN')
        && !error.message.includes('leak-value'))
  }
  assert.equal(loadConfig({ ...valid, FRONTEND_ORIGIN: 'http://localhost:4173' }).frontendOrigin, 'http://localhost:4173')
})
