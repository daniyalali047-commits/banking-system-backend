import {Router} from  'express'
import { authmidleware } from "../middleware/auth-middlware.js";
import { transaction  , initaialFundingForUser} from "../controllers/transaction-controller.js";
import systemAuthmiddleware from "../middleware/system-middleware.js";

export const transactionRoute = Router()


//POST /api/transaction/new-transaction => for transfering funds user to user
transactionRoute.post("/new-transaction", authmidleware, transaction)


//post api for for initial funding to an acc
//POST => /api/transaction/system/initial-funds
transactionRoute.post("/system/initial-funds", systemAuthmiddleware , initaialFundingForUser)

