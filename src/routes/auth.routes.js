import express from 'express'
import { UserRegisterController ,LoginController  , verifyOtpController , resendOtpController} from '../controllers/user-controller.js';

const Router = express()

Router.post("/register" ,UserRegisterController )
Router.post("/verify-otp" ,verifyOtpController )
Router.post("/resend-otp", resendOtpController);
Router.post("/login" ,LoginController )

export default Router

