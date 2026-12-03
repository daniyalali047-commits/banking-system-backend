import express from "express";
import { authmidleware } from "../middleware/auth-middlware.js";
import { accountcreate } from "../controllers/account.controller.js";

const router = express.Router();

router.post("/", authmidleware, accountcreate);

export default router;