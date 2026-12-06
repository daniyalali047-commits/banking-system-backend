import mongoose from 'mongoose'

const ledgerSchema = new mongoose.Schema({
    account: {
        type: mongoose.Schema.ObjectId,
        ref: "user-account",
        required: [true, "Ledger must be associated with the desired account"],
        index: true,
        immutable: true
    },

    amount: {
        type: Number,
        required: [true, "Amount is needed for creating ledger entry "],
        immutable: true
    },
    transaction: {
        type: mongoose.Schema.ObjectId,
        required: [true, "Ledger must be associated with an transaction"],
        ref: "transaction",
        index: true,
        immutable: true
    },

    type:{
        type:String,
        enum: {
        values: ["CREDIT", "DEBIT"],
        message: "Type can either be CREDIT or DEBIT",

    },
    required: true,
    immutable: true
    }


})

//Because ledger are single source of truth thus it cannot be changed further after it had been created 
function preventledgermodification(){
    throw new Error("Ledger entries are immuatble and cannot be changed , modified , deleted");
    
}

ledgerSchema.pre('findOneAndUpdate' , preventledgermodification) 
ledgerSchema.pre('updateOne' , preventledgermodification) 
ledgerSchema.pre('deleteOne'  , preventledgermodification)
ledgerSchema.pre('remove' , preventledgermodification) 
ledgerSchema.pre('deleteMany' , preventledgermodification) 
ledgerSchema.pre('updateMany' , preventledgermodification) 


export const ledgerModel = mongoose.model("ledger" , ledgerSchema)