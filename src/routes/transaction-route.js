import {Router} from  'express'
import { authmidleware } from "../middleware/auth-middlware.js";
import { transaction } from "../controllers/transaction-controller.js";

export const transactionRoute = Router()

transactionRoute.post("/new-transaction", authmidleware, transaction)