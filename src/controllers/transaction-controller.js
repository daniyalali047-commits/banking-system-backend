import { transactionModel } from "../models/transaction-model";
import { ledgerModel } from "../models/ledgerSchema";
import userModel from "../models/user-model";
import { sendTransactionCompleteEmail, sendTransactionFailedEmail } from "../services/welcome-email";
import mongoose from 'mongoose'




export const transaction = async (req, resp) => {
    const { fromAccount, idempotencykey, toAccount, amount } = req.body


   //1. Validate request
    if (!fromAccount || !idempotencykey || !toAccount || !amount) {
        return resp.status(400).json({
            message: "Transaction cannot pe processed further. These are required : fromAccount, idempotencykey, toAccount  ,amount "
        })
    }

    const fromaccounts = await userModel.findOne({ _id: fromAccount })

    const ToAccounts = await userModel.findOne({ _id: toAccount })

    if (!fromaccounts || !ToAccounts) {
        return resp.status(400).json({
            message: "fromAcocunt Or ToAccount are missing"
        })
    }

 if (fromAccount === toAccount) {
      return resp.status(400).json({
        message: "fromAccount and toAccount cannot be the same",
      });
    }

    //2. validate idempotencyKey

    if (transactionExistWithIdempotencykey) {
      const { status } = transactionExistWithIdempotencykey;

      if (status === "COMPLETED") {
        return resp.status(200).json({
          message: "Transaction already processed",
          transaction: "transactionExistWithIdempotencykey",
        });
      }

      if (status === "PENDING") {
        return resp.status(202).json({
          message: "Transaction is in process",
        });
      }

      if (status === "FAILED") {
        return resp.status(409).json({
          message: "Transaction processing failed",
 
        });
      }

      if (status === "REVERSED") {
        return resp.status(409).json({
          message: "Transaction was reversed. Please try again",
          
        });
      }
    }


    //3 . Now checking account status

    if(senderAccount.status !=="ACTIVE" || reciverAccount.status !=="ACTIVE"){
        return resp.status(400).json({
            message:"Sender Account & Reciever Account Must be ACTIVE"
        })
    }

// 4 . Deriving sender bealnace from ledger

const balanceSummary = await ledgerModel.aggregate([
  {
    $match: {
      account: fromaccounts._id,
    },
  },
  {
    $group: {
      _id: "$account",
      totalCredit: {
        $sum: {
          $cond: [{ $eq: ["$type", "CREDIT"] }, "$ammount", 0],
        },
      },
      totalDebit: {
        $sum: {
          $cond: [{ $eq: ["$type", "DEBIT"] }, "$ammount", 0],
        },
      },
    },
  },
]);

const currentBalance =
  balanceSummary.length > 0
    ? balanceSummary[0].totalCredit - balanceSummary[0].totalDebit
    : 0;


 if(currentBalance < ammount){
return resp.status(400).json({
    message: `Insufficient balance. Current Balance is  ${currentBalance}. Requested Amount is ${ammount}`,
  });
 }


// 5 . Create transaction (PENDING)

const session = await mongoose.startSession()

session.startTransaction()

const transaction = await transactionModel.create({
  fromAccount,
  toAccount,
  idempotencykey,
  status:"PENDING"
}, {session})

}