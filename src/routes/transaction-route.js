import {Router} from  'express'
import { authmidleware } from "../middleware/auth-middlware.js";

export const transactionRoute = Router()

transactionRoute.post("/new-transaction" ,  authmidleware)