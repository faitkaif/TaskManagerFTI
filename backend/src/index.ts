import { createApp } from './app.js'
import { ConfigError, loadConfig, type AppConfig } from './config.js'

let config: AppConfig
try {
  config = loadConfig(process.env)
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  console.error(`Ошибка конфигурации: ${error.message}. Задайте переменные окружения сервиса (локально — backend/.env по образцу .env.example; на хостинге — в настройках Environment).`)
  process.exit(1)
}

createApp(config).listen(config.port, config.host, () => {
  console.log(`API слушает ${config.host}:${config.port} (CORS: ${config.frontendOrigin})`)
})
