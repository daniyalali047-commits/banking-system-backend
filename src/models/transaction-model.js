import mongoose from 'mongoose'

const transactionSchema = new mongoose.Schema(
  {
    referenceId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    fromAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user-account",
      index: true,
      required:[true , "Transaction must be associated with a from account"]
    },
    toAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user-account",
      index: true,
      required:[true , "Transaction must be associated with a to account"]
    },
    amount: {
      type: Number,
      required: true,
      min: [1, "Amount must be greater than zero"],
    },

    idempotencykey:{
        type:String,
        required:[true , "idempotencykey is needed for making an transaction"],
        index:true,
        unique:true
    },
    status: {
      type: String,
      enum: {
        values:["PENDING", "COMPLETED", "FAILED", "REVERSED"]},

    },
  
  },
  { timestamps: true }
);

export const transactionModel = mongoose.model("user-transactions" , transactionSchema)