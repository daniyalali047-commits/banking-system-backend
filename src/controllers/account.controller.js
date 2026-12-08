import { useraccountmodel } from "../models/user-acc-model.js";
import { balanceSummary } from "../external-services/service1.js";
import userModel from "../models/user-model.js";


export const accountcreate = async(req , resp)=>{
const user = req.user

const account = await useraccountmodel.create({
    user:user._id

})

resp.status(201).json({
    account
})
}

export const getALLAccountsofUser = async(req , resp)=>{

    const acounts = await useraccountmodel.find({user:req.user._id})

    if(!acounts){
        return resp.status(404).json({
            message:"User-Account Not found"
        })
    }
    return resp.status(201).json({
        acounts,
        email: req.user.email,
        name: req.user.username
    })
}

export const getUserAccountBalance = async (req , resp)=>{
   const {accountId} = req.params

  

   const account = await useraccountmodel.findOne({
    _id:accountId,
    user:req.user._id,
})

 if(!account){
    return resp.status(404).json({
        message:"Account Not found"
    })
   }

   const balancefetch = await balanceSummary(accountId)
   
   resp.status(200).json({
    accountId:accountId,
    balancefetch
   })
}