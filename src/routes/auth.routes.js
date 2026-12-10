import express from 'express'
import { UserRegisterController ,LoginController  , verifyOtpController , resendOtpController ,LogoutController} from '../controllers/user-controller.js';

const Router = express()

Router.post("/register" ,UserRegisterController )
Router.post("/verify-otp" ,verifyOtpController )
Router.post("/resend-otp", resendOtpController);
Router.post("/login" ,LoginController )
Router.post("/logout" , LogoutController)

export default Router

