import { createApp } from './app.js'
import { ConfigError, loadConfig, type AppConfig } from './config.js'

let config: AppConfig
try {
  config = loadConfig(process.env)
} catch (error) {
  if (!(error instanceof ConfigError)) throw error
  console.error(`Ошибка конфигурации: ${error.message}. Заполните backend/.env по образцу .env.example.`)
  process.exit(1)
}

createApp(config).listen(config.port, () => {
  console.log(`API: http://localhost:${config.port} (CORS: ${config.frontendOrigin})`)
})
