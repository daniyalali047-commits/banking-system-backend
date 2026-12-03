import { useraccountmodel } from "../models/user-acc-model.js";


export const accountcreate = async(req , resp)=>{
const user = req.user

const account = await useraccountmodel.create({
    user:user._id

})

resp.status(201).json({
    account
})
}