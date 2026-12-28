// Настройки процесса читаются один раз при старте; createApp получает их аргументом.
export type SupabaseSettings = {
  supabaseUrl: string
  supabasePublishableKey: string
}

export type AppConfig = SupabaseSettings & {
  port: number
  frontendOrigin: string
}

export class ConfigError extends Error {}

function isHttpUrl(value: string) {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

// Секретный ключ и service_role обходят RLS — этому приложению они не нужны.
// Старый ключ-JWT проверяем по полю role без проверки подписи: это защита от ошибки настройки, а не авторизация.
function isPrivilegedKey(key: string) {
  if (key.startsWith('sb_secret_')) return true
  const parts = key.split('.')
  if (parts.length !== 3) return false
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))
    return typeof payload === 'object' && payload !== null && 'role' in payload && payload.role === 'service_role'
  } catch {
    return false
  }
}

// Сообщения называют переменные, но никогда не содержат их значений.
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const problems: string[] = []
  const supabaseUrl = env.SUPABASE_URL?.trim() ?? ''
  const supabasePublishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? ''

  if (!supabaseUrl) problems.push('не задан SUPABASE_URL')
  else if (!isHttpUrl(supabaseUrl)) problems.push('SUPABASE_URL должен быть адресом вида https://…')
  if (!supabasePublishableKey) problems.push('не задан SUPABASE_PUBLISHABLE_KEY')
  else if (isPrivilegedKey(supabasePublishableKey)) {
    problems.push('в SUPABASE_PUBLISHABLE_KEY указан секретный ключ (sb_secret_… или service_role); нужен publishable key')
  }

  const port = env.PORT?.trim() ? Number(env.PORT) : 3000
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT должен быть целым числом от 1 до 65535')

  if (problems.length > 0) throw new ConfigError(problems.join('; '))
  return {
    supabaseUrl,
    supabasePublishableKey,
    port,
    frontendOrigin: env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173',
  }
}
