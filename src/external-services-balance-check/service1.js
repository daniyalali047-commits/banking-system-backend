
import mongoose from "mongoose";
import { ledgerModel } from "../models/ledgerSchema.js";

export const balanceSummary = async (accountId) => {
  const accountObjectId = new mongoose.Types.ObjectId(accountId);

  const summary = await ledgerModel.aggregate([
    {
      $match: {
        account: accountObjectId,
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

  return summary.length > 0
    ? summary[0].totalCredit - summary[0].totalDebit
    : 0;
};