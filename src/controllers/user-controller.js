import userModel from "../models/user-model.js";
import jwt from "jsonwebtoken";
import { sendWelcomeEmail } from "../services/welcome-email.js";
import crypto from "crypto";


// Route => /api/auth/register
export const UserRegisterController = async (req, resp) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return resp.status(400).json({
        message: "Username, email, and password are required",
      });
    }

    const userexist = await userModel.findOne({ email });
    if (userexist) {
      return resp.status(422).json({
        message: "User Already exist with email",
      });
    }

    //creating otp
    const otp = crypto.randomInt(100000, 999999).toString();

    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");

    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);


    const user = await userModel.create({ email, password, username, isVerified: false, otpHash, otpExpiry });
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: "2d",
    });

    resp.cookie("token", token)

    resp.status(200).json({
      user: {
        userId: user._id,
        email: user.email,
        username: user.username,
        isVerified: user.isVerified
      },
      token,
    });

    try {
      await sendWelcomeEmail(user.email, user.username, otp);
    } catch (emailError) {
      console.error("Failed to send welcome email and otp:", emailError.message);
    }
  } catch (error) {
    resp.status(500).json({
      error: error.message
    })
  }

}

//Route => api/auth/verify-otp
export const verifyOtpController = async (req, resp) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return resp.status(400).json({ message: "Email and OTP are required" });
    }

    const user = await userModel.findOne({ email });
    if (!user) {
      return resp.status(404).json({ message: "User not found" });
    }

    if (user.isVerified) {
      return resp.status(200).json({ message: "Account is already verified" });
    }

    if (!user.otpHash || !user.otpExpiry || user.otpExpiry < new Date()) {
      return resp.status(400).json({ message: "OTP has expired. Please request a new one." });
    }

    const incomingHash = crypto.createHash("sha256").update(String(otp).trim()).digest("hex");
    if (incomingHash !== user.otpHash) {
      return resp.status(400).json({ message: "Invalid OTP" });
    }

    user.isVerified = true;
    user.otpHash = undefined;
    user.otpExpiry = undefined;
    await user.save();

    return resp.status(200).json({ message: "Account verified successfully" });
  } catch (error) {
    return resp.status(500).json({ error: error.message });
  }
};

//Route => /api/auth/resend-otp
export const resendOtpController = async (req, resp) => {
  try {
    const { email } = req.body

    if (!email) {
      return resp.status(400).json({
        message: "Email is required to send a new otp"
      })
    }


    const user = await userModel.findOne({ email })

    if (!user) {
      return resp.status(400).json({
        message: "User not found, Try entering a valid email"
      })
    }

    if (user.isVerified) {
      return resp.status(200).json({ message: "Account is already verified" });
    }

    //recreating the otp
    const otp = crypto.randomInt(100000, 999999).toString();

    const otpHash = crypto.createHash("sha256").update(otp).digest("hex");

    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);


    //saving the hash and expiry of otp in db
    user.otpHash = otpHash;
    user.otpExpiry = otpExpiry;
    await user.save();


resp.status(200).json({
      message: "OTP is resend successfully. Check You email"
    })

    try {
      await sendWelcomeEmail(user.email, user.username, otp)
    } catch (error) {
      console.error("Error occured while sending email" , error.message)
    }

  } catch (error) {
    error: error.message
  }


}


//user login controller
//Route => /api/auth/login

export const LoginController = async (req, resp) => {
  // const authHeader = req.headers.authorization;
  // const bearerToken =
  //   authHeader && authHeader.startsWith("Bearer ")
  //     ? authHeader.split(" ")[1]
  //     : null;
  // const existingToken = req.cookies?.token || bearerToken;

  // if (existingToken) {
  //   try {
  //     const decodedToken = jwt.verify(existingToken, process.env.JWT_SECRET);
  //     const loggedInUser = await userModel.findById(decodedToken.userId).select("-password");

  //     if (loggedInUser) {
  //       return resp.status(200).json({
  //         message: "Already logged in",
  //         user: {
  //           _id: loggedInUser._id,
  //           email: loggedInUser.email,
  //           username: loggedInUser.username,
  //         },
  //       });
  //     }
  //   } catch {
  //     // Invalid or expired tokens should not prevent a fresh login.
  //   }
  // }

  const { email, password } = req.body

  const user = await userModel.findOne({ email }).select("+password")

  if (!user) {
    return resp.status(401).json({
      message: "Email or pass is invalid. Try Again"
    })
  }

  const passvaild = await user.comparePassword(password)

  if (!passvaild) {
    return resp.status(401).json({
      message: "Email or pass is invalid. Try Again"
    })
  }
  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: "2d" })

  resp.cookie("token", token)

  resp.status(200).json({
    user: {
      _id: user._id,
      email: user.email,
      username: user.username
    },
    token
  })

}