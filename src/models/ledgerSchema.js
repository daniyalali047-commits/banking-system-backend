import mongoose from 'mongoose'

const ledgerSchema = new mongoose.Schema({
    account:{
        type:mongoose.Schema.ObjectId,
        ref:"account",
        required:[true , "Ledger must be associated with the desired account"],
        index:true,
        immutable:true
    },

    
})