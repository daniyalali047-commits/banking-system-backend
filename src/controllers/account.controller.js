import { useraccountmodel } from "../models/user-acc-model.js";
import { balanceSummary } from "../external-services-balance-check/service1.js";
import userModel from "../models/user-model.js";


export const accountcreate = async (req, resp) => {
    const userId = req.user._id;
    const accountalreadyexist = await useraccountmodel.findOne({ user: userId });

    if (accountalreadyexist) {
        return resp.status(409).json({
            message: "Bank Account already exist with the current Gmail address",
            account: accountalreadyexist
        });
    }

    const account = await useraccountmodel.create({ user: userId });

    resp.status(201).json({
        account
    });
}

export const getALLAccountsofUser = async (req, resp) => {

    const acounts = await useraccountmodel.find({ user: req.user._id })

    if (!acounts) {
        return resp.status(404).json({
            message: "User-Account Not found"
        })
    }
    return resp.status(201).json({
        acounts,
        email: req.user.email,
        name: req.user.username
    })
}

export const getUserAccountBalance = async (req, resp) => {
    const { accountId } = req.params



    const account = await useraccountmodel.findOne({
        _id: accountId,
        user: req.user._id,
    })

    if (!account) {
        return resp.status(404).json({
            message: "Account Not found"
        })
    }

    const balancefetch = await balanceSummary(accountId)

    resp.status(200).json({
        accountId: accountId,
        balancefetch
    })
}