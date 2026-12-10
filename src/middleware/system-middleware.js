import userModel from "../models/user-model.js";
import jwt from 'jsonwebtoken'
import tokenBlacklistModel from "../models/token-blacklist-model.js"

export default  async function systemAuthMiddlware(req , resp , next){
const token = req.cookies.token || req.headers.authorization?.split(" ")[1]

if(!token){
    return resp.status(401).json({
        message: "Token is missing"
    })
}

  const tokenAlreadyBlacklisted = await tokenBlacklistModel.findOne({token})

  if(tokenAlreadyBlacklisted){
    return resp.status(401).json({
      message: "Unauthorized access. Token is blacklisted",
    });
  }
try{
const decoded = jwt.verify(token , process.env.JWT_SECRET)
const systemuser = await userModel.findById(decoded.userId).select("+SystemUser")


if(!systemuser.SystemUser){
    return resp.status(403).json({
        message: "You are not a system user. Forbidden access"
    })
}

req.user = systemuser
next()
}


catch(error){
    return resp.status(401).json({
        message: "Invalid token"
    })
}
}