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
    port: 3000, frontendOrigin: 'http://localhost:5173',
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
