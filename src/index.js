import express from 'express'
import Router from './routes/auth.routes.js'
import cookieParser from 'cookie-parser'

 const app = express()


 app.use(express.json())
 app.use(cookieParser())
  app.use("/api/auth" , Router)
export default app