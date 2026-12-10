import userModel from "../models/user-model.js";
import jwt from "jsonwebtoken";
import tokenBlacklistModel from "../models/token-blacklist-model.js";

export const authmidleware = async (req, resp, next) => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : null;

  const token = req.cookies?.token || bearerToken;

  if (!token) {
    return resp.status(401).json({
      message: "Unauthorized access. Token is missing",
    });
  }

  const tokenAlreadyBlacklisted = await tokenBlacklistModel.findOne({token})

  if(tokenAlreadyBlacklisted){
    return resp.status(401).json({
      message: "Unauthorized access. Token is blacklisted",
    });
  }

  try {
    const tokenverify = jwt.verify(token, process.env.JWT_SECRET);
    const user = await userModel.findById(tokenverify.userId).select("-password");

    if (!user) {
      return resp.status(401).json({
        message: "Unauthorized access. User not found",
      });
    }

    req.user = user;
    return next();
  } catch (error) {
    return resp.status(401).json({
      message: "Token is invalid",
    });
  }
};