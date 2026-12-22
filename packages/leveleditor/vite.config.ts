import { defineConfig } from 'vite'

// Pages 部署（gh-pages /Zephrism/leveleditor/）時以環境變數切子路徑；本機 dev/preview 留在根路徑
export default defineConfig({
  base: process.env.ZEPHRISM_PAGES === '1' ? '/Zephrism/leveleditor/' : '/',
})
