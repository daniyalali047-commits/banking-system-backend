import express from 'express'
import Router from './routes/auth.routes.js'
import router from './routes/account-route.js'
import cookieParser from 'cookie-parser'
import { transactionRoute } from './routes/transaction-route.js'


 const app = express()


 app.use(express.json())
 app.use(cookieParser())

 //for auth routes
  app.use("/api/auth" , Router)

  //for user acc routes
app.use("/api/account", router)

//for transaction routes
app.use("/api/transaction" ,transactionRoute)
export default app