import { randomUUID } from "crypto";
import mongoose from "mongoose";
import { transactionModel } from "../models/transaction-model.js";
import { ledgerModel } from "../models/ledgerSchema.js";
import { useraccountmodel } from "../models/user-acc-model.js";
import {
  sendTransactionCompleteEmail,
  sendTransactionFailedEmail,
} from "../services/welcome-email.js";

// Tracks idempotency keys that are currently being processed in a transaction
const inFlightKeys = new Set();

export const transaction = async (req, resp) => {
  const { fromAccount, idempotencykey, toAccount, amount } = req.body;

  // 1. Validate required fields and positive transfer amount
  if (!fromAccount || !idempotencykey || !toAccount || !amount) {
    return resp.status(400).json({
      message:
        "These fields are required: fromAccount, idempotencykey, toAccount, amount",
    });
  }

  const numericAmount = Number(amount);
  if (Number.isNaN(numericAmount) || numericAmount <= 0) {
    return resp.status(400).json({
      message: "Amount must be greater than zero",
    });
  }

  if (fromAccount === toAccount) {
    return resp.status(400).json({
      message: "fromAccount and toAccount cannot be the same",
    });
  }

  // Fetch sender and receiver accounts along with basic user details for emails
  const fromaccounts = await useraccountmodel
    .findById(fromAccount)
    .populate("user", "email username");
  const ToAccounts = await useraccountmodel
    .findById(toAccount)
    .populate("user", "email username");

  if (!fromaccounts || !ToAccounts) {
    return resp.status(400).json({
      message: "fromAccount or toAccount is missing",
    });
  }

  // 2. Enforce idempotency against already-recorded transactions
  const transactionExistWithIdempotencykey = await transactionModel.findOne({
    idempotencykey,
  });

  if (transactionExistWithIdempotencykey) {
    const { status } = transactionExistWithIdempotencykey;

    if (status === "COMPLETED") {
      return resp.status(200).json({
        message:
          "Transaction already processed with the same idempotencykey. For creating new one try with different idempotencykey",
        transaction: transactionExistWithIdempotencykey,
      });
    }

    if (status === "PENDING") {
      return resp.status(409).json({
        message: "Transaction is already in progress, try again later",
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

  // Prevent concurrent duplicate requests with the same key while a session is active
  if (inFlightKeys.has(idempotencykey)) {
    return resp.status(409).json({
      message: "Transaction is already in progress, try again later",
    });
  }

  // 3. Verify both sender and receiver accounts are active
  if (fromaccounts.status !== "ACTIVE" || ToAccounts.status !== "ACTIVE") {
    return resp.status(400).json({
      message: "Sender Account & Reciever Account Must be ACTIVE",
    });
  }

  // 4. Calculate sender's current balance from double-entry ledger history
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

  if (currentBalance < numericAmount) {
    return resp.status(400).json({
      message: `Insufficient balance. Current Balance is ${currentBalance}. Requested Amount is ${numericAmount}`,
    });
  }

  // 5. Execute atomic double-entry transaction inside a MongoDB session
  inFlightKeys.add(idempotencykey);
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    // Create the transaction record in PENDING state first
    const [transaction] = await transactionModel.create(
      [
        {
          referenceId: randomUUID(),
          fromAccount: fromaccounts._id,
          toAccount: ToAccounts._id,
          idempotencykey,
          amount: numericAmount,
          status: "PENDING",
        },
      ],
      { session }
    );

    // Record both DEBIT (sender) and CREDIT (receiver) ledger entries atomically
    await ledgerModel.create(
      [
        {
          account: fromaccounts._id,
          amount: numericAmount,
          transaction: transaction._id,
          type: "DEBIT",
        },
        {
          account: ToAccounts._id,
          amount: numericAmount,
          transaction: transaction._id,
          type: "CREDIT",
        },
      ],
      { session, ordered: true }
    );

    // Simulated delay for testing duplicate/in-flight requests (remove in production)
    await new Promise((resolve) => setTimeout(resolve, 15000));

    // Mark transaction as COMPLETED and commit all session changes together
    transaction.status = "COMPLETED";
    await transaction.save({ session });
    await session.commitTransaction();

    // Send completion email after commit; do not fail the response if email fails
    try {
      await sendTransactionCompleteEmail({
        fromAccount: fromaccounts._id,
        fromName: fromaccounts.user?.username,
        fromEmail: fromaccounts.user?.email,
        toAccount: ToAccounts._id,
        toName: ToAccounts.user?.username,
        toEmail: ToAccounts.user?.email,
        amount: numericAmount,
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
  } catch (err) {
    // Roll back uncommitted ledger/transaction changes if an error occurs
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    // Notify users about the failed transaction without blocking error response
    try {
      await sendTransactionFailedEmail({
        fromEmail: fromaccounts?.user?.email,
        toEmail: ToAccounts?.user?.email,
        amount: numericAmount,
        reason: err.message,
        currency: ToAccounts?.currency,
      });
    } catch (mailError) {
      console.error("Failed email error:", mailError.message);
    }

    // Return 409 for duplicate key or MongoDB write/transaction conflicts
    const isConflictError =
      err.code === 11000 ||
      err.message?.includes("Please retry your operation or multi-document transaction");

    if (isConflictError) {
      return resp.status(409).json({
        message: "Transaction is already in progress, try again later",
      });
    }

    return resp.status(500).json({
      message: "Transaction failed",
      error: err.message,
    });
  } finally {
    // Always release the in-flight key lock and close the MongoDB session
    inFlightKeys.delete(idempotencykey);
    await session.endSession();
  }
};



export const initaialFundingForUser = async (req, resp) => {
  const { toAccount, amount, idempotencykey } = req.body;

  if (!toAccount || !amount || !idempotencykey) {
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


  if (!fromUserAccount) {
    return resp.status(400).json({
      message: "System user does not exist",
    });
  }


  const session = await mongoose.startSession()
  session.startTransaction()

  const transaction = new transactionModel({
    referenceId: randomUUID(),
    fromAccount: fromUserAccount._id,
    toAccount: ToAccount._id,
    amount,
    idempotencykey,
    status: "PENDING"
  })


  const debitLedgerEntries = await ledgerModel.create([{
    account: fromUserAccount._id,
    amount,
    type: "DEBIT",
    transaction: transaction._id
  }], { session })

  const creditLedgerEntries = await ledgerModel.create([{
    account: ToAccount._id,
    amount,
    type: "CREDIT",
    transaction: transaction._id
  }], { session })

  transaction.status = "COMPLETED"
  await transaction.save({ session })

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
    message: "Initial funding completed successfully",
    transaction: transaction
  })
}
