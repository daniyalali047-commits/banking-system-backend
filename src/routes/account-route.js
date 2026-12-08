import express from "express";
import { authmidleware } from "../middleware/auth-middlware.js";
import { accountcreate ,getALLAccountsofUser , getUserAccountBalance } from "../controllers/account.controller.js";

const router = express.Router();

router.post("/", authmidleware, accountcreate);

router.get("/get-accounts" , authmidleware , getALLAccountsofUser)

//api for fetching user account balance
router.get("/user-balance/:accountId", authmidleware, getUserAccountBalance);

export default router;