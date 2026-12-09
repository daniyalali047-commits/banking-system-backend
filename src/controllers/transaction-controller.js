import { randomUUID } from "crypto";
import { transactionModel } from "../models/transaction-model.js";
import { ledgerModel } from "../models/ledgerSchema.js";
import { useraccountmodel } from "../models/user-acc-model.js";
import { sendTransactionCompleteEmail, sendTransactionFailedEmail } from "../services/welcome-email.js";
import mongoose from 'mongoose'
import { promises } from "dns";




export const transaction = async (req, resp) => {
    const { fromAccount, idempotencykey, toAccount, amount } = req.body


   //1. Validate request
    if (!fromAccount || !idempotencykey || !toAccount || !amount) {
        return resp.status(400).json({
            message: "These fields are required: fromAccount, idempotencykey, toAccount, amount"
        })
    }

    if (amount <= 0) {
        return resp.status(400).json({
            message: "Amount must be greater than zero"
        })
    }

    const fromaccounts = await useraccountmodel.findById(fromAccount).populate("user", "email username")
    const ToAccounts = await useraccountmodel.findById(toAccount).populate("user", "email username")

    if (!fromaccounts || !ToAccounts) {
        return resp.status(400).json({
            message: "fromAccount or toAccount is missing"
        })
    }

 if (fromAccount === toAccount) {
      return resp.status(400).json({
        message: "fromAccount and toAccount cannot be the same",
      });
    }

    //2. validate idempotencyKey

    const transactionExistWithIdempotencykey =
      await transactionModel.findOne({ idempotencykey })

    if (transactionExistWithIdempotencykey) {
      const { status } = transactionExistWithIdempotencykey;

      if (status === "COMPLETED") {
        return resp.status(200).json({
          message: "Transaction already processed with the same idempotencykey. For creating new one try with different idempotencykey",
          transaction:transactionExistWithIdempotencykey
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

    if(fromaccounts.status !== "ACTIVE" || ToAccounts.status !== "ACTIVE"){
        return resp.status(400).json({
            message:"Sender Account & Reciever Account Must be ACTIVE"
        })
    }

// 4 . Deriving sender balance from ledger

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
          $cond: [{ $eq: ["$type", "CREDIT"] }, "$amount", 0],
        },
      },
      totalDebit: {
        $sum: {
          $cond: [{ $eq: ["$type", "DEBIT"] }, "$amount", 0],
        },
      },
    },
  },
]);

const currentBalance =
  balanceSummary.length > 0
    ? balanceSummary[0].totalCredit - balanceSummary[0].totalDebit
    : 0;


  if(currentBalance < amount){
return resp.status(400).json({
     message: `Insufficient balance. Current Balance is ${currentBalance}. Requested Amount is ${amount}`,
  });
 }

 // 5 . Create transaction (PENDING)
 const session = await mongoose.startSession()
 try {
   session.startTransaction()

   const [transaction] = await transactionModel.create([{
     referenceId: randomUUID(),
     fromAccount: fromaccounts._id,
     toAccount: ToAccounts._id,
     idempotencykey,
     amount,
     status: "PENDING"
   }], { session })

   await ledgerModel.create([{
     account: fromaccounts._id,
     amount,
     transaction: transaction._id,
     type: "DEBIT"
   }], { session })

   // Simulate a 100-second delay before creating the credit ledger entry.
  //  await new Promise((resolve) => setTimeout(resolve, 15000)); // 15 seconds delay

   await ledgerModel.create([{
     account: ToAccounts._id,
     amount,
     type: "CREDIT",
     transaction: transaction._id
   }], { session })

   transaction.status = "COMPLETED";
  await transaction.save({ session });

  await session.commitTransaction();


  // Transaction committed -> success email 
  try {
    await sendTransactionCompleteEmail({
      fromAccount: fromaccounts._id,
      fromName: fromaccounts.user?.username,
      fromEmail: fromaccounts.user?.email,
      toAccount: ToAccounts._id,
      toName: ToAccounts.user?.username,
      toEmail: ToAccounts.user?.email,
      amount,
      transactionId: transaction._id,
      currency: ToAccounts.currency,
    });
  } catch (mailError) {
    console.error("Success email error:", mailError.message);
  }

  return resp.status(201).json({
    message: "Transaction completed successfully",
    transaction,
  });

  // Transaction fail/rollback -> failed/not-success email
  await session.abortTransaction();

  try {
    await sendTransactionFailedEmail({
      fromEmail: fromaccounts?.user?.email,
      toEmail: ToAccounts?.user?.email,
      amount,
      reason: error.message,
      currency: ToAccounts?.currency,
    });
  } catch (mailError) {
    console.error("Failed email error:", mailError.message);
  }

  return resp.status(500).json({
    message: "Transaction failed",
    error: error.message,
  });
} finally {
  session.endSession();
}

}





export const initaialFundingForUser = async (req, resp) => {
  const { toAccount, amount, idempotencykey } = req.body;

  if(!toAccount || !amount || !idempotencykey){
    return resp.status(400).json({
      message: "toAccount , amount and idempotencykey are required."
    })
  }

  
//Idempotency check and sending proper response on again doing transaction
  const existingTransaction = await transactionModel.findOne({ idempotencykey });
  
  if (existingTransaction) {
    if (existingTransaction.status === "COMPLETED") {
      return resp.status(200).json({
        message: "Transaction already processed",
        transaction: existingTransaction,
      });
    }

    if (existingTransaction.status === "PENDING") {
      return resp.status(202).json({
        message: "Transaction is in process",
        transaction: existingTransaction,
      });
    }

    return resp.status(409).json({
      message: `Transaction cannot be retried because its status is ${existingTransaction.status}`,
      transaction: existingTransaction,
    });
  }

  const ToAccount = await useraccountmodel.findById(toAccount).populate("user", "email username");

  if (!ToAccount) {
    return resp.status(400).json({
      message: "ToAccount does not exist",
    });
  }

  const toEmail = ToAccount.user?.email;

  const fromUserAccount = await useraccountmodel.findOne({
    user: req.user._id,
  });


  if(!fromUserAccount){
    return resp.status(400).json({
      message: "System user does not exist",
    });
  }


  const session = await mongoose.startSession()
  session.startTransaction()

  const transaction = new transactionModel({
referenceId: randomUUID(),
fromAccount:fromUserAccount._id,
toAccount:ToAccount._id,
amount,
idempotencykey,
status:"PENDING"
  })


  const debitLedgerEntries = await ledgerModel.create([{
    account:fromUserAccount._id,
    amount,
    type:"DEBIT",
    transaction:transaction._id
  } ] , {session})

  const creditLedgerEntries = await ledgerModel.create([{
    account:ToAccount._id,
     amount,
    type:"CREDIT",
    transaction:transaction._id
  } ] , {session})

  transaction.status = "COMPLETED"
  await transaction.save({session})

  await session.commitTransaction()
  session.endSession()


  //Sending Emails
  try {
    await sendTransactionCompleteEmail({
      fromAccount: fromUserAccount._id,
      fromName: req.user.username,
      fromEmail: req.user.email,
      toAccount: ToAccount._id,
      toName: ToAccount.user?.username,
      toEmail,
      amount,
      transactionId: transaction._id,
      currency: ToAccount.currency,
    });
  } catch (mailError) {
    console.error("Initial funding email error:", mailError.message);
  }

  return resp.status(201).json({
    message:"Initial funding completed successfully",
    transaction:transaction
  })
}
